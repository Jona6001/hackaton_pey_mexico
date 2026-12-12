/**
 * Cliente de la API de Pey (https://docs.pey.mx). Lo nuevo del hackatón.
 * La API key solo vive aquí, en el servidor: nunca llega al navegador.
 */
import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface PeyPush {
  transactionId: string;
  codiId: string;
}
export interface PeyQr {
  id: string;
  qrString: string;
  qrImage?: string | null;
}
export interface PeyTransaction {
  id: string;
  status: 'PENDING' | 'PAID';
  amount: number;
  datePaid?: number; // Unix en segundos, solo cuando ya se pagó
}
export interface PeyLink {
  id: string;
  url: string;
}
export interface PeyLinkStatus {
  id: string;
  status: 'PENDING' | 'PROCESSING' | 'PAID' | 'PARTIAL';
  transactions?: { id?: string; transactionId?: string; paymentMethod?: 'CARD' | 'CODI'; datePaid?: number }[];
}

interface ChargeInput {
  amount: number;
  concept: string;
  numRef: string;
  orderId: string;
}

/** Error de Pey convertido en un mensaje para la persona que cobra. */
export class PeyError extends HttpException {
  /** Pey responde `{ error: { type, message } }`; su mensaje se usa si no hay uno propio. */
  constructor(status: number, type?: string, peyMessage?: string) {
    const messages: Record<string, string> = {
      INCOMPLETE_PARAMETERS: 'Pey rechazó los datos del cobro. Revisa el número de celular.',
      INVALID_PARAMETER: 'Pey rechazó los datos del cobro. Revisa el número de celular.',
      INVALID_AMOUNT: 'Monto inválido para CoDi.',
      INVALID_STATE: 'La API key de Pey no tiene CoDi habilitado: conéctala a la cuenta CoDi en el portal de Pey.',
      // p. ej. "El teléfono no está registrado en Banxico.": ese celular no tiene CoDi activado.
      CREATE_CODI_PN_ERROR: `${peyMessage ?? 'Pey no pudo enviar el cobro a ese celular.'} El celular de quien paga necesita CoDi activado en la app de su banco. También puedes cobrar con QR.`,
      CALL_LIMIT_REACHED: 'Pey está recibiendo demasiadas solicitudes. Intenta en un momento.',
    };
    const message =
      (type && messages[type]) ||
      (status === 401 || status === 403 ? 'La API key de Pey no es válida.' : peyMessage) ||
      'No se pudo contactar a Pey. Intenta de nuevo.';
    const code =
      status === 429
        ? HttpStatus.TOO_MANY_REQUESTS
        : status >= 400 && status < 500 && status !== 401 && status !== 403
          ? HttpStatus.BAD_REQUEST // datos rechazados: lo corrige quien cobra
          : HttpStatus.BAD_GATEWAY;
    super(message, code);
  }
}

@Injectable()
export class PeyService {
  private readonly log = new Logger('Pey');
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly bankAccountId: string;
  /** QRs cuya respuesta de pagos ya se registró (la forma no está documentada). */
  private readonly qrLogged = new Set<string>();

  constructor(config: ConfigService) {
    this.baseUrl = config.get<string>('PEY_API_URL', 'https://api.pey.mx').replace(/\/+$/, '');
    this.apiKey = config.get<string>('PEY_API_KEY', '').trim(); // vacía solo en local (main.ts)
    this.bankAccountId = config.get<string>('PEY_BANK_ACCOUNT_ID', '').trim();
  }

  /** Mensaje de cobro CoDi al celular del cliente. Expira en 360 s (mínimo de Pey). */
  createPush(phoneNumber: string, c: ChargeInput) {
    return this.call<PeyPush>('POST', '/codi/pn', {
      amount: c.amount,
      phoneNumber,
      concept: c.concept,
      numRef: c.numRef,
      metadata: { orderId: c.orderId },
      ...this.account(),
    });
  }

  /** QR CoDi para escanear con la app del banco. */
  createQr(c: ChargeInput, expirationSeconds: number) {
    return this.call<PeyQr>('POST', '/codi/qr', {
      amount: c.amount,
      concept: c.concept.slice(0, 40), // máximo de Pey para QR
      expiration: expirationSeconds,
      generateImage: true,
      numRef: c.numRef,
      metadata: { orderId: c.orderId },
      ...this.account(),
    });
  }

  getTransaction(id: string) {
    return this.call<PeyTransaction>('GET', `/transaction/${encodeURIComponent(id)}`);
  }

  /**
   * Link de pago: página de Pey para pagar con tarjeta (o CoDi). No necesita
   * celular registrado en CoDi. Pey exige successUrl y backUrl en https.
   */
  createLink(c: ChargeInput, returnUrl: string) {
    return this.call<PeyLink>('POST', '/payment-link/create', {
      amount: c.amount,
      successUrl: returnUrl,
      backUrl: returnUrl,
      clientReferenceId: c.orderId,
      metadata: { orderId: c.orderId, concept: c.concept },
    });
  }

  getLink(id: string) {
    return this.call<PeyLinkStatus>('GET', `/payment-link/${encodeURIComponent(id)}`);
  }

  /**
   * Total pagado a un QR. Un QR CoDi no es una transacción: sus pagos se listan
   * en /transaction/codi/qr/:id como `{ items: [...], nextToken }` (20 por página,
   * los más recientes primero). La primera respuesta con pagos se registra en el log.
   */
  async getQrPaidAmount(id: string): Promise<number> {
    const data = await this.call<{ items?: { amount?: number | string; status?: string }[] }>(
      'GET',
      `/transaction/codi/qr/${encodeURIComponent(id)}`,
    );
    const list = data?.items ?? [];
    if (list.length && !this.qrLogged.has(id)) {
      this.qrLogged.add(id);
      this.log.log(`Pagos del QR ${id}: ${JSON.stringify(data).slice(0, 800)}`);
    }
    return list
      .filter((t) => !t.status || t.status === 'PAID')
      .reduce((sum, t) => sum + Number(t.amount ?? 0), 0);
  }

  private account() {
    return this.bankAccountId ? { bankAccountId: this.bankAccountId } : {};
  }

  private async call<T>(method: 'GET' | 'POST', path: string, body?: object): Promise<T> {
    if (!this.apiKey) {
      throw new HttpException('Falta PEY_API_KEY en back/.env: sin ella no se puede cobrar. El resto de la demo funciona.', 503);
    }
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15_000),
      });
    } catch (err) {
      this.log.warn(`${method} ${path} sin respuesta: ${(err as Error).message}`);
      throw new PeyError(503);
    }
    const text = await res.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!res.ok) {
      this.log.warn(`${method} ${path} → ${res.status} ${text.slice(0, 300)}`);
      const err = data?.error ?? data;
      throw new PeyError(res.status, err?.type, typeof err?.message === 'string' ? err.message : undefined);
    }
    return data as T;
  }
}
