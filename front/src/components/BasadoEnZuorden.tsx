/**
 * Declaración del hackatón: qué ya existía (Zuorden) y qué se construyó (cobro con Pey).
 */
export default function BasadoEnZuorden({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <p className="text-[11px] leading-snug text-neutral-400">
        Basado en <strong className="text-neutral-200">Zuorden</strong>. Nuevo en el Hackatón México: cobro{' '}
        <strong className="text-secondary">CoDi con Pey</strong>.
      </p>
    );
  }
  return (
    <aside className="glass-card flex gap-3 p-4 text-sm" aria-label="Sobre esta demo">
      <img src="/images/logo.webp" alt="Zuorden" className="logo-shadow h-10 w-10 shrink-0 object-contain" />
      <p className="leading-relaxed text-neutral-300">
        Demo basada en <strong className="text-neutral-50">Zuorden</strong>. El menú por QR de mesa, el tablero de
        cocina y el ticket ya existían en Zuorden. Durante el Hackatón México se construyó el{' '}
        <strong className="text-secondary">cobro CoDi con la API de Pey</strong> y la actualización automática de la
        orden al confirmarse el pago.
      </p>
    </aside>
  );
}
