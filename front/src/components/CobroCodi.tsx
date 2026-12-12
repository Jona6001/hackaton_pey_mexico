'use client';

/**
 * Cobro con Pey (lo nuevo del hackatón). Lo usan el comensal y cocina:
 * - Celular: mensaje de cobro CoDi (push) al celular de quien paga.
 * - QR CoDi: se escanea con la app del banco.
 * - Tarjeta: link de pago de Pey; no necesita CoDi ni celular registrado.
 * El estado llega en vivo por el socket: unpaid → waiting → paid (ticket) | expired.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { CreditCard, ExternalLink, QrCode, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { api, money, type Order, type PagoResult, type PeyMethod } from '@/lib/api';
import { qrImage } from '@/lib/qr';
import Ticket from './Ticket';

interface Props {
  order: Order;
  onOrder: (o: Order) => void;
  businessName?: string;
}

const METHODS = [
  { m: 'push', label: 'Celular', sub: 'CoDi', Icon: Smartphone },
  { m: 'qr', label: 'QR', sub: 'CoDi', Icon: QrCode },
  { m: 'link', label: 'Tarjeta', sub: 'Link de Pey', Icon: CreditCard },
] as const;

const ACTION: Record<PeyMethod, string> = {
  push: 'Enviar cobro CoDi de',
  qr: 'Generar QR CoDi de',
  link: 'Generar link de pago de',
};

/** Hora actual que avanza cada segundo mientras `active`, para la cuenta regresiva. */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function qrSrc(qr: NonNullable<PagoResult['qr']>) {
  if (qr.image) return qr.image.startsWith('data:') ? qr.image : `data:image/png;base64,${qr.image}`;
  return qrImage(qr.string);
}

export default function CobroCodi({ order, onOrder, businessName }: Props) {
  const [method, setMethod] = useState<PeyMethod>('push');
  const [phone, setPhone] = useState('');
  const [sending, setSending] = useState(false);
  const [qr, setQr] = useState<PagoResult['qr']>(null);
  const [editing, setEditing] = useState(false);
  const now = useNow(order.paymentStatus === 'waiting');

  if (order.paymentStatus === 'paid') return <Ticket order={order} businessName={businessName} />;

  const charge = async (m: PeyMethod) => {
    if (m === 'push' && !/^\d{10}$/.test(phone)) {
      toast.error('Escribe un celular de 10 dígitos.');
      return;
    }
    setSending(true);
    try {
      const res = await api.pagar(order.id, m === 'push' ? { method: 'push', phone } : { method: m });
      setQr(res.qr);
      setEditing(false);
      onOrder(res.order);
      toast.success(
        m === 'push' ? 'Solicitud de cobro enviada al celular' : m === 'qr' ? 'QR CoDi listo para escanear' : 'Link de pago listo',
      );
    } catch (err) {
      toast.error((err as Error).message, { duration: 8000 });
    } finally {
      setSending(false);
    }
  };

  // ── Esperando a que Pey confirme ──
  if (order.paymentStatus === 'waiting' && !editing) {
    const left = order.pey.expiresAt ? Math.max(0, Math.round((new Date(order.pey.expiresAt).getTime() - now) / 1000)) : 0;
    return (
      <div className="space-y-3 text-center" aria-live="polite">
        {order.pey.method === 'link' && order.pey.linkUrl ? (
          <>
            <CreditCard size={36} className="mx-auto text-primary-light" aria-hidden />
            <p className="font-semibold text-neutral-50">Paga {money(order.total)} con tarjeta en la página de Pey</p>
            <a
              href={order.pey.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary flex items-center justify-center gap-2 py-3"
            >
              <ExternalLink size={18} aria-hidden /> Abrir página de pago
            </a>
            <p className="text-sm text-neutral-400">o escanéalo con la cámara de tu celular:</p>
            <img src={qrImage(order.pey.linkUrl)} alt="QR del link de pago" className="mx-auto w-44 rounded-xl bg-white p-2" />
          </>
        ) : order.pey.method === 'qr' ? (
          qr ? (
            <>
              <p className="text-sm text-neutral-300">Escanea con la app de tu banco (sección CoDi):</p>
              <img src={qrSrc(qr)} alt={`QR CoDi por ${money(order.total)}`} className="mx-auto w-56 max-w-full rounded-xl bg-white p-2" />
            </>
          ) : (
            <p className="text-sm text-neutral-300">
              Hay un QR CoDi activo en otra pantalla.{' '}
              <button type="button" className="font-semibold text-primary-light underline" onClick={() => charge('qr')} disabled={sending}>
                Mostrarlo aquí
              </button>
            </p>
          )
        ) : (
          <>
            <Smartphone size={40} className="mx-auto text-tertiary" aria-hidden />
            <p className="font-semibold text-neutral-50">Revisa la app de tu banco</p>
            <p className="text-sm text-neutral-300">
              Se envió una solicitud de cobro CoDi por <strong>{money(order.total)}</strong> al celular terminación{' '}
              <strong>{order.pey.phoneLast4}</strong>. Solo apruébala.
            </p>
          </>
        )}
        <p className="inline-flex items-center gap-2 rounded-full bg-tertiary/15 px-3 py-1 text-sm font-semibold text-tertiary">
          <span className="h-2 w-2 animate-pulse rounded-full bg-tertiary" aria-hidden />
          Esperando confirmación de Pey · {left > 0 ? mmss(left) : 'por expirar'}
        </p>
        <button type="button" onClick={() => setEditing(true)} className="block w-full text-sm text-neutral-400 underline hover:text-neutral-200">
          Cambiar método de pago
        </button>
      </div>
    );
  }

  // ── Elegir método ──
  const submit = (e: FormEvent) => {
    e.preventDefault();
    charge(method);
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      {order.paymentStatus === 'expired' && (
        <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
          El cobro anterior expiró sin pago. Elige un método y envía otro.
        </p>
      )}

      <div role="tablist" aria-label="Método de pago" className="grid grid-cols-3 gap-2">
        {METHODS.map(({ m, label, sub, Icon }) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={method === m}
            onClick={() => setMethod(m)}
            className={`flex flex-col items-center gap-0.5 rounded-xl border-2 px-1 py-2 text-sm font-semibold transition-colors ${
              method === m ? 'border-primary bg-primary/15 text-primary-light' : 'border-surface-border text-neutral-400 hover:text-neutral-100'
            }`}
          >
            <Icon size={18} aria-hidden />
            {label}
            <span className="text-[10px] font-normal opacity-80">{sub}</span>
          </button>
        ))}
      </div>

      {method === 'push' && (
        <label className="block">
          <span className="mb-1 block text-sm text-neutral-300">Celular de quien paga (10 dígitos)</span>
          <input
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            maxLength={10}
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
            placeholder="5512345678"
            className="w-full rounded-xl border-2 border-surface-border bg-neutral-900 px-3 py-2.5 text-lg tracking-widest text-neutral-50 outline-none focus:border-primary"
          />
          <span className="mt-1 block text-xs text-neutral-400">
            Necesita CoDi activado en la app de su banco. Ahí llega la solicitud de cobro; solo hay que aprobarla.
          </span>
        </label>
      )}
      {method === 'qr' && (
        <p className="text-sm text-neutral-300">
          Se muestra un QR CoDi por el total. Se escanea desde la sección CoDi de la app del banco.
        </p>
      )}
      {method === 'link' && (
        <p className="text-sm text-neutral-300">
          Se abre la página de pago de Pey para pagar con <strong>tarjeta de débito o crédito</strong>. No necesita CoDi ni
          registrar el celular.
        </p>
      )}

      <button type="submit" disabled={sending || (method === 'push' && phone.length !== 10)} className="btn-primary w-full py-3">
        {sending ? 'Enviando a Pey…' : `${ACTION[method]} ${money(order.total)}`}
      </button>
      {editing && (
        <button type="button" onClick={() => setEditing(false)} className="block w-full text-sm text-neutral-400 underline">
          Volver a la espera
        </button>
      )}
      <p className="text-center text-[11px] text-neutral-500">Pagos procesados por Pey · CoDi de Banxico</p>
    </form>
  );
}
