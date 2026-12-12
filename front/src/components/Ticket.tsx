import { CheckCircle2, Printer } from 'lucide-react';
import { mesaLabel, money, type Order } from '@/lib/api';

const METODO = { push: 'CoDi · push al celular', qr: 'CoDi · QR', link: 'Link de pago Pey' } as const;

const fecha = (iso: string) =>
  new Date(iso).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });

/** Ticket de la orden pagada, con los datos del cobro de Pey. Se imprime con window.print(). */
export default function Ticket({ order, businessName }: { order: Order; businessName?: string }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-secondary">
        <CheckCircle2 size={28} aria-hidden />
        <p className="text-lg font-bold">¡Pagado {order.pey.paidWith === 'CARD' ? 'con tarjeta' : 'con CoDi'}!</p>
      </div>

      <div className="ticket rounded-xl border border-surface-border bg-neutral-900/60 p-4 font-mono text-[13px] leading-relaxed">
        <p className="text-center text-sm font-bold">{businessName ?? 'Zuorden'}</p>
        <p className="text-center">
          Orden #{order.number} · {mesaLabel(order)}
        </p>
        <p className="text-center text-neutral-400">{fecha(order.createdAt)}</p>
        <hr className="my-2 border-dashed border-neutral-600" />
        {order.items.map((l, i) => (
          <div key={i} className="flex justify-between gap-2">
            <span>
              {l.qty} × {l.productName}
              {l.variantName && l.variantName !== l.productName ? ` (${l.variantName})` : ''}
            </span>
            <span>{money(l.price * l.qty)}</span>
          </div>
        ))}
        <hr className="my-2 border-dashed border-neutral-600" />
        <div className="flex justify-between font-bold">
          <span>TOTAL</span>
          <span>{money(order.total)}</span>
        </div>
        <hr className="my-2 border-dashed border-neutral-600" />
        <p className="font-bold">PAGADO {order.pey.paidWith === 'CARD' ? 'CON TARJETA' : 'CON CoDi'} vía Pey</p>
        <p>Método: {METODO[order.pey.method ?? 'push']}{order.pey.method === 'push' ? ` •••• ${order.pey.phoneLast4 ?? ''}` : ''}</p>
        {order.pey.codiId && (
          <p className="break-all">
            {order.pey.method === 'link' ? 'Link Pey' : order.pey.method === 'qr' ? 'QR CoDi' : 'Folio CoDi'}: {order.pey.codiId}
          </p>
        )}
        {order.pey.transactionId && <p className="break-all">Transacción: {order.pey.transactionId}</p>}
        {order.paidAt && <p>Pagado: {fecha(order.paidAt)}</p>}
        <p className="mt-2 text-center text-neutral-400">Gracias por tu visita</p>
      </div>

      <button type="button" onClick={() => window.print()} className="no-print btn-outline flex w-full items-center justify-center gap-2 py-2.5 text-sm">
        <Printer size={16} aria-hidden /> Imprimir ticket
      </button>
    </div>
  );
}
