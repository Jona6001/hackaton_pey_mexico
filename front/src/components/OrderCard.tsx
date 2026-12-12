import { Pause, Play, Check, Receipt, Smartphone, XCircle } from 'lucide-react';
import { mesaLabel, money, type Order, type OrderStatus } from '@/lib/api';
import PaymentBadge from './PaymentBadge';

/**
 * Tarjeta del tablero, recortada de OrderCard de Zuorden: mismas transiciones
 * (Iniciar → Terminar, con Pausar), Cancelar y el botón nuevo "Cobrar con Pey".
 */
export default function OrderCard({
  order,
  onStatus,
  onCobrar,
  onCancel,
}: {
  order: Order;
  onStatus: (status: Exclude<OrderStatus, 'cancelled'>) => void;
  onCobrar: () => void;
  onCancel: () => void;
}) {
  const paid = order.paymentStatus === 'paid';
  const cancelled = order.status === 'cancelled';
  const hora = new Date(order.createdAt).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

  return (
    <article className={`glass-card space-y-2 p-3 ${cancelled ? 'opacity-70' : paid ? 'border-secondary/40' : ''}`}>
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-bold text-neutral-50">
            #{order.number} · {mesaLabel(order)}
          </p>
          <p className="text-xs text-neutral-500">{hora}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          {cancelled && (
            <span className="inline-flex items-center gap-1 rounded-full border border-danger/30 bg-danger/15 px-2 py-0.5 text-xs font-semibold text-danger">
              <XCircle size={13} aria-hidden /> Cancelado
            </span>
          )}
          {(!cancelled || paid || order.paymentStatus === 'waiting') && <PaymentBadge status={order.paymentStatus} />}
        </div>
      </header>

      <ul className="space-y-0.5 text-sm">
        {order.items.map((l, i) => (
          <li key={i} className="text-neutral-200">
            <span className="font-bold">{l.qty}×</span> {l.productName}
            {l.variantName !== l.productName && <span className="text-neutral-400"> ({l.variantName})</span>}
            {l.notes && (
              <span className={`block pl-5 text-xs ${/alergi/i.test(l.notes) ? 'font-bold text-danger' : 'text-tertiary'}`}>“{l.notes}”</span>
            )}
          </li>
        ))}
      </ul>

      <p className="border-t border-surface-border pt-2 text-right font-bold text-neutral-50">{money(order.total)}</p>

      {cancelled ? (
        paid && (
          <button type="button" onClick={onCobrar} className="btn-outline flex w-full items-center justify-center gap-1 px-2 py-2 text-sm">
            <Receipt size={14} aria-hidden /> Ver ticket
          </button>
        )
      ) : (
      <div className="flex flex-wrap gap-2">
        {order.status === 'pending' && (
          <button type="button" onClick={() => onStatus('in_progress')} className="btn-outline flex flex-1 items-center justify-center gap-1 px-2 py-2 text-sm">
            <Play size={14} aria-hidden /> Iniciar
          </button>
        )}
        {order.status === 'in_progress' && (
          <>
            <button type="button" onClick={() => onStatus('pending')} className="btn-outline flex items-center justify-center gap-1 px-2 py-2 text-sm" aria-label="Pausar">
              <Pause size={14} aria-hidden />
            </button>
            <button type="button" onClick={() => onStatus('completed')} className="btn-outline flex flex-1 items-center justify-center gap-1 px-2 py-2 text-sm">
              <Check size={14} aria-hidden /> Terminar
            </button>
          </>
        )}
        <button
          type="button"
          onClick={onCobrar}
          className={
            paid
              ? 'btn-outline flex flex-1 items-center justify-center gap-1 px-2 py-2 text-sm'
              : 'flex flex-1 items-center justify-center gap-1 rounded-xl border-2 border-strong bg-secondary px-2 py-2 text-sm font-semibold text-white transition-colors hover:bg-secondary-dark'
          }
        >
          {paid ? <Receipt size={14} aria-hidden /> : <Smartphone size={14} aria-hidden />}
          {paid ? 'Ver ticket' : order.paymentStatus === 'waiting' ? 'Ver cobro' : 'Cobrar con Pey'}
        </button>
        {!paid && (
          <button
            type="button"
            onClick={onCancel}
            aria-label={`Cancelar pedido ${order.number}`}
            title="Cancelar pedido"
            className="flex items-center justify-center rounded-xl border-2 border-danger/50 px-2.5 py-2 text-danger transition-colors hover:bg-danger/10"
          >
            <XCircle size={16} aria-hidden />
          </button>
        )}
      </div>
      )}
    </article>
  );
}
