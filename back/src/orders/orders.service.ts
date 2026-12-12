import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, Repository } from 'typeorm';
import { OrderLine, OrderStatus, PeyMethod, PeyOrder } from '../entities/pey-order.entity';
import { Business, Category, Product, ProductVariant } from '../entities/zuorden.entities';
import { PeyService } from '../pey/pey.service';
import { CreateOrderDto } from './orders.dto';
import { OrdersGateway } from './orders.gateway';

/** Un push CoDi vive 360 s (mínimo de Pey). El QR se deja 10 min. */
const PUSH_SECONDS = 360;
const QR_SECONDS = 600;
/** El link de Pey no expira; se deja de revisar a los 30 min (ponytail: webhook payment_link.status_updated). */
const LINK_SECONDS = 1800;
/**
 * Pushes por celular cada 10 min. El cobro es público (lo usa el comensal),
 * así que esto evita usar la demo para mandar solicitudes a números ajenos.
 * ponytail: en memoria; con varias instancias del backend iría en la base.
 */
const PUSH_PER_PHONE = 3;
const PUSH_WINDOW_MS = 10 * 60 * 1000;

const round2 = (n: number) => Math.round(n * 100) / 100;
/** Concepto CoDi solo en ASCII, por si el banco no acepta acentos ni símbolos. */
const ascii = (s: string) => s.normalize('NFD').replace(/[^\x20-\x7E]/g, '');

export type OrderView = ReturnType<typeof toView>;

/** Lo que ven cocina y el comensal. Del celular solo salen los últimos 4 dígitos. */
export function toView(o: PeyOrder) {
  return {
    id: o.id,
    number: o.number,
    mesa: o.tableLabel,
    customerName: o.customerName,
    items: o.items,
    total: o.total,
    status: o.status,
    paymentStatus: o.paymentStatus,
    pey: {
      method: o.peyMethod,
      transactionId: o.peyTransactionId,
      codiId: o.peyCodiId,
      phoneLast4: o.peyPhoneLast4,
      linkUrl: o.peyLinkUrl,
      paidWith: o.peyPaidWith,
      expiresAt: o.peyExpiresAt,
    },
    paidAt: o.paidAt,
    createdAt: o.createdAt,
  };
}

@Injectable()
export class OrdersService {
  private readonly businessId: string;
  private readonly maxAmount: number;
  private readonly frontUrl: string;

  constructor(
    config: ConfigService,
    @InjectRepository(PeyOrder) private readonly orders: Repository<PeyOrder>,
    @InjectRepository(Business) private readonly businesses: Repository<Business>,
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(ProductVariant) private readonly variants: Repository<ProductVariant>,
    private readonly pey: PeyService,
    private readonly gateway: OrdersGateway,
  ) {
    this.businessId = config.getOrThrow<string>('BUSINESS_ID');
    // Vacío o 0 = sin tope.
    this.maxAmount = Number(config.get<string>('PEY_MAX_AMOUNT', '1')) || Infinity;
    // A dónde regresa Pey después del link de pago. Pey exige https: en local
    // (http://localhost) el regreso a https://localhost no carga, pero el pago
    // se detecta igual y la pestaña del menú se actualiza sola.
    const front = config.get<string>('FRONT_URL') || config.get<string>('CORS_ORIGIN', 'http://localhost:7001').split(',')[0];
    this.frontUrl = front.trim().replace(/^http:\/\//, 'https://').replace(/\/+$/, '');
  }

  /** Menú real del negocio en Zuorden (solo lectura). */
  async menu() {
    const [business, categories, products] = await Promise.all([
      this.businesses.findOneBy({ id: this.businessId }),
      this.categories.find({ where: { businessId: this.businessId }, order: { name: 'ASC' } }),
      this.products.find({ where: { businessId: this.businessId }, relations: { variants: true }, order: { name: 'ASC' } }),
    ]);
    if (!business) throw new NotFoundException('BUSINESS_ID no existe en la tabla businesses de Zuorden');
    const withVariants = products.filter((p) => p.variants.length);
    const used = new Set(withVariants.map((p) => p.categoryId));
    return {
      businessName: business.name,
      maxAmount: Number.isFinite(this.maxAmount) ? this.maxAmount : null,
      categories: categories.filter((c) => used.has(c.id)).map(({ id, name, icon }) => ({ id, name, icon })),
      products: withVariants.map((p) => ({
        id: p.id,
        categoryId: p.categoryId,
        name: p.name,
        image: p.image,
        badge: p.badge,
        variants: p.variants
          .sort((a, b) => a.price - b.price)
          .map(({ id, name, price }) => ({ id, name, price })),
      })),
    };
  }

  /** Crea el pedido. Precios y total salen de la base, nunca del navegador. */
  async create(dto: CreateOrderDto) {
    const ids = [...new Set(dto.items.map((i) => i.variantId))];
    const found = await this.variants.find({
      where: { id: In(ids), product: { businessId: this.businessId } },
      relations: { product: true },
    });
    const byId = new Map(found.map((v) => [v.id, v]));
    if (byId.size !== ids.length) throw new BadRequestException('Algún producto ya no está disponible. Recarga el menú.');

    const items: OrderLine[] = dto.items.map((i) => {
      const v = byId.get(i.variantId)!;
      return {
        variantId: v.id,
        productName: v.product.name,
        variantName: v.name,
        price: v.price,
        qty: i.qty,
        ...(i.notes?.trim() ? { notes: i.notes.trim() } : {}),
      };
    });
    const total = round2(items.reduce((sum, l) => sum + l.price * l.qty, 0));
    if (total <= 0) throw new BadRequestException('El pedido no tiene monto.');

    const order = await this.orders.save(
      this.orders.create({
        businessId: this.businessId,
        tableLabel: dto.mesa?.trim() || null,
        customerName: dto.customerName?.trim() || null,
        items,
        total,
      }),
    );
    const view = toView(await this.get(order.id));
    this.gateway.emit('newOrder', view);
    return view;
  }

  async findOne(id: string) {
    return toView(await this.get(id));
  }

  /** Pedidos de las últimas 24 h, para el tablero de cocina. */
  async listRecent() {
    // ponytail: Zuorden usa el "día del negocio" (arranca 4:00 AM hora local); aquí bastan 24 h.
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const rows = await this.orders.find({
      where: { businessId: this.businessId, createdAt: MoreThan(since) },
      order: { createdAt: 'ASC' },
    });
    return rows.map(toView);
  }

  async updateStatus(id: string, status: OrderStatus) {
    const order = await this.get(id);
    if (order.status === 'cancelled') throw new ConflictException('La orden está cancelada.');
    order.status = status;
    return this.saveAndEmit(order);
  }

  /**
   * Cancela un pedido no pagado. El comensal solo mientras la cocina no lo
   * empieza; cocina, en cualquier momento. Si había un cobro en espera, el poller
   * lo sigue revisando hasta que expire: si llegan a pagarlo, la orden se ve como
   * cancelada y pagada en cocina (Pey no tiene cómo anular un cobro CoDi enviado).
   */
  async cancel(id: string, by: 'cliente' | 'staff') {
    const order = await this.get(id);
    if (order.status === 'cancelled') return toView(order);
    if (order.paymentStatus === 'paid') throw new ConflictException('No se puede cancelar una orden pagada.');
    if (by === 'cliente' && order.status !== 'pending') {
      throw new ConflictException('La cocina ya empezó tu pedido. Pide al staff que lo cancele.');
    }
    order.status = 'cancelled';
    return this.saveAndEmit(order);
  }

  /**
   * Manda el cobro a Pey y deja la orden "esperando pago". El poller
   * (pey.poller.ts) revisa cada 3 s hasta que Pey diga PAID o expire.
   */
  async startPayment(id: string, method: PeyMethod, phone?: string) {
    const order = await this.get(id);
    if (order.paymentStatus === 'paid') throw new ConflictException('Esta orden ya está pagada.');
    if (order.status === 'cancelled') throw new ConflictException('La orden está cancelada.');
    if (order.total > this.maxAmount) {
      throw new BadRequestException(
        `El total ($${order.total.toFixed(2)}) pasa el tope de prueba de $${this.maxAmount.toFixed(2)}. Usa productos de $0.01.`,
      );
    }

    const charge = {
      amount: order.total,
      concept: ascii(`${order.tableLabel ? `Mesa ${order.tableLabel}` : 'Para llevar'} - Orden ${order.number}`),
      numRef: String(order.number % 10_000_000), // Pey: 1 a 7 dígitos
      orderId: order.id,
    };

    // ponytail: reintentar mientras está "waiting" reemplaza la transacción; la anterior deja de revisarse.
    let qr: { image: string | null; string: string } | null = null;
    order.peyTransactionId = null;
    order.peyPhoneLast4 = null;
    order.peyLinkUrl = null;
    if (method === 'push') {
      if (!phone) throw new BadRequestException('Falta el celular.');
      if (!this.allowPush(phone)) {
        throw new HttpException(
          'Ya se enviaron varios cobros a ese celular. Espera unos minutos o paga con QR o tarjeta.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      const res = await this.pey.createPush(phone, charge);
      order.peyTransactionId = res.transactionId;
      order.peyCodiId = res.codiId;
      order.peyPhoneLast4 = phone.slice(-4);
      order.peyExpiresAt = new Date(Date.now() + PUSH_SECONDS * 1000);
    } else if (method === 'qr') {
      const res = await this.pey.createQr(charge, QR_SECONDS);
      order.peyCodiId = res.id;
      order.peyExpiresAt = new Date(Date.now() + QR_SECONDS * 1000);
      qr = { image: res.qrImage ?? null, string: res.qrString };
    } else {
      const back = `${this.frontUrl}/menu${order.tableLabel ? `?mesa=${encodeURIComponent(order.tableLabel)}` : ''}`;
      const res = await this.pey.createLink(charge, back);
      // La URL se pinta como enlace en el navegador: solo https.
      if (!/^https:\/\//i.test(res.url ?? '')) throw new HttpException('Pey no devolvió un link de pago válido.', HttpStatus.BAD_GATEWAY);
      order.peyCodiId = res.id;
      order.peyLinkUrl = res.url;
      order.peyExpiresAt = new Date(Date.now() + LINK_SECONDS * 1000);
    }
    order.peyMethod = method;
    order.paymentStatus = 'waiting';
    const view = await this.saveAndEmit(order);
    return { order: view, qr };
  }

  /** Lo llama el poller cuando Pey confirma. El WHERE evita marcar (y avisar) dos veces. */
  async markPaid(id: string, paid: { at: Date; with: 'CODI' | 'CARD'; transactionId?: string }) {
    const res = await this.orders.update(
      { id, paymentStatus: 'waiting' },
      {
        paymentStatus: 'paid',
        paidAt: paid.at,
        peyPaidWith: paid.with,
        ...(paid.transactionId ? { peyTransactionId: paid.transactionId } : {}),
      },
    );
    if (res.affected) this.gateway.emit('orderUpdated', toView(await this.get(id)));
  }

  async markExpired(id: string) {
    const res = await this.orders.update({ id, paymentStatus: 'waiting' }, { paymentStatus: 'expired' });
    if (res.affected) this.gateway.emit('orderUpdated', toView(await this.get(id)));
  }

  /** Cobros en espera de este negocio, para el poller. */
  waiting() {
    return this.orders.find({ where: { businessId: this.businessId, paymentStatus: 'waiting' } });
  }

  private readonly pushes = new Map<string, number[]>();

  /** true si a ese celular le quedan pushes en la ventana; si sí, cuenta este. */
  private allowPush(phone: string) {
    const now = Date.now();
    if (this.pushes.size > 500) {
      for (const [p, times] of this.pushes) if (now - times[times.length - 1] > PUSH_WINDOW_MS) this.pushes.delete(p);
    }
    const recent = (this.pushes.get(phone) ?? []).filter((t) => now - t < PUSH_WINDOW_MS);
    if (recent.length >= PUSH_PER_PHONE) return false;
    this.pushes.set(phone, [...recent, now]);
    return true;
  }

  private async get(id: string) {
    const order = await this.orders.findOneBy({ id, businessId: this.businessId });
    if (!order) throw new NotFoundException('No encontramos esa orden.');
    return order;
  }

  private async saveAndEmit(order: PeyOrder) {
    const view = toView(await this.orders.save(order));
    this.gateway.emit('orderUpdated', view);
    return view;
  }
}
