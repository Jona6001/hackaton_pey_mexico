import { Banknote, CheckCircle2, CircleDashed, XCircle } from 'lucide-react';
import type { PaymentStatus } from '@/lib/api';

// Adaptado de getPaymentBadge en Zuorden (components/OrderCard.tsx).
const BADGES: Record<PaymentStatus, { label: string; className: string; Icon: typeof Banknote }> = {
  unpaid: { label: 'Por cobrar', className: 'bg-neutral-800/60 text-neutral-300 border-neutral-700', Icon: Banknote },
  waiting: { label: 'Esperando pago', className: 'bg-tertiary/15 text-tertiary border-tertiary/30', Icon: CircleDashed },
  paid: { label: 'Pagado', className: 'bg-secondary/15 text-secondary border-secondary/30', Icon: CheckCircle2 },
  expired: { label: 'Cobro expiró', className: 'bg-danger/15 text-danger border-danger/30', Icon: XCircle },
};

export default function PaymentBadge({ status }: { status: PaymentStatus }) {
  const { label, className, Icon } = BADGES[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${className}`}>
      <Icon size={13} className={status === 'waiting' ? 'animate-spin [animation-duration:2.5s]' : ''} aria-hidden />
      {label}
    </span>
  );
}
