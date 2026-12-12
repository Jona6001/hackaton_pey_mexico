'use client';

/**
 * Tablero de cocina (como KitchenBoard de Zuorden) con el cobro vía Pey (CoDi o tarjeta).
 * Requiere la sesión de cocina. Pedidos y pagos llegan en vivo por el socket.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ExternalLink, Flame, ListChecks, LogOut, QrCode, Timer, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import BasadoEnZuorden from '@/components/BasadoEnZuorden';
import CobroCodi from '@/components/CobroCodi';
import MesasQr from '@/components/MesasQr';
import OrderCard from '@/components/OrderCard';
import Sheet from '@/components/Sheet';
import { api, ApiError, mesaLabel, staffToken, type Order, type OrderStatus } from '@/lib/api';
import { connectOrders } from '@/lib/socket';

const COLUMNS = [
  { status: 'pending', title: 'PENDIENTES', Icon: Timer, color: 'text-tertiary' },
  { status: 'in_progress', title: 'EN PROCESO', Icon: Flame, color: 'text-primary-light' },
  { status: 'completed', title: 'LISTOS', Icon: ListChecks, color: 'text-secondary' },
] as const;

/** Timbre corto sin archivo de audio (Web Audio). */
function chime() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1320, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
    osc.onended = () => ctx.close();
  } catch {
    /* sin audio: no pasa nada */
  }
}

export default function CocinaPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [businessName, setBusinessName] = useState<string>();
  const [cobrando, setCobrando] = useState<string | null>(null);
  const [showQrs, setShowQrs] = useState(false);
  const [online, setOnline] = useState(false);
  const ordersRef = useRef<Order[]>([]);
  ordersRef.current = orders ?? [];

  const logout = useCallback(() => {
    staffToken.clear();
    router.replace('/login');
  }, [router]);

  const upsert = useCallback(
    (o: Order) => setOrders((prev) => (prev?.some((x) => x.id === o.id) ? prev.map((x) => (x.id === o.id ? o : x)) : [...(prev ?? []), o])),
    [],
  );

  const load = useCallback(
    () =>
      api
        .staffOrders()
        .then(setOrders)
        .catch((e: ApiError) => (e.status === 401 ? logout() : toast.error(e.message))),
    [logout],
  );

  useEffect(() => {
    const token = staffToken.get();
    if (!token) {
      router.replace('/login');
      return;
    }
    load();
    api.menu().then((m) => setBusinessName(m.businessName)).catch(() => {});

    const socket = connectOrders(token);
    socket.on('connect', () => {
      setOnline(true);
      socket.emit('joinStaff');
      load(); // por si algo llegó mientras estaba desconectado
    });
    socket.on('disconnect', () => setOnline(false));
    socket.on('unauthorized', logout);
    socket.on('newOrder', (o: Order) => {
      upsert(o);
      chime();
      toast.info(`Nuevo pedido #${o.number} · ${mesaLabel(o)}`);
    });
    socket.on('orderUpdated', (o: Order) => {
      const before = ordersRef.current.find((x) => x.id === o.id);
      if (before?.paymentStatus === 'waiting' && o.paymentStatus === 'paid') {
        chime();
        toast.success(`Orden #${o.number} pagada ${o.pey.paidWith === 'CARD' ? 'con tarjeta' : 'con CoDi'}`);
      }
      if (before && before.status !== 'cancelled' && o.status === 'cancelled') {
        toast.info(`Orden #${o.number} cancelada`);
      }
      upsert(o);
    });
    const poll = setInterval(load, 15_000); // respaldo si el socket se cae
    return () => {
      clearInterval(poll);
      socket.disconnect();
    };
  }, [router, load, logout, upsert]);

  const cancelar = (o: Order) => {
    const aviso =
      o.paymentStatus === 'waiting'
        ? `¿Cancelar la orden #${o.number}? Tiene un cobro en espera: si el cliente ya lo aprobó, no la canceles.`
        : `¿Cancelar la orden #${o.number} · ${mesaLabel(o)}?`;
    if (!window.confirm(aviso)) return;
    api
      .staffCancelar(o.id)
      .then(upsert)
      .catch((e: ApiError) => (e.status === 401 ? logout() : toast.error(e.message)));
  };

  const cancelados = (orders ?? []).filter((o) => o.status === 'cancelled').reverse();

  const setStatus = (id: string, status: Exclude<OrderStatus, 'cancelled'>) =>
    api
      .setStatus(id, status)
      .then(upsert)
      .catch((e: ApiError) => (e.status === 401 ? logout() : toast.error(e.message)));

  const cobroOrder = orders?.find((o) => o.id === cobrando);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-surface-border px-4 py-3">
        <img src="/images/zuordenLOGOTEXT.webp" alt="Zuorden" className="logo-shadow h-9 object-contain" />
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 truncate font-bold text-neutral-50">
            Cocina{businessName ? ` · ${businessName}` : ''}
            <span
              className={`h-2 w-2 rounded-full ${online ? 'bg-secondary' : 'bg-danger'}`}
              title={online ? 'En vivo' : 'Sin conexión en vivo'}
              aria-label={online ? 'En vivo' : 'Sin conexión en vivo'}
            />
          </h1>
          <BasadoEnZuorden compact />
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setShowQrs(true)} className="btn-outline flex items-center gap-1.5 px-3 py-2 text-sm">
            <QrCode size={16} aria-hidden /> QR de mesas
          </button>
          <a href="/menu?mesa=1" target="_blank" rel="noreferrer" className="btn-outline flex items-center gap-1.5 px-3 py-2 text-sm">
            <ExternalLink size={16} aria-hidden /> Menú
          </a>
          <button type="button" onClick={logout} className="btn-outline flex items-center gap-1.5 px-3 py-2 text-sm" aria-label="Salir">
            <LogOut size={16} aria-hidden />
          </button>
        </div>
      </header>

      <main className="grid flex-1 gap-4 p-4 md:grid-cols-3">
        {COLUMNS.map(({ status, title, Icon, color }) => {
          const list = (orders ?? []).filter((o) => o.status === status);
          if (status === 'completed') list.reverse(); // listos: el más reciente arriba
          return (
            <section key={status} aria-label={title} className="flex min-h-0 flex-col gap-3">
              <h2 className={`flex items-center gap-2 text-sm font-bold ${color}`}>
                <Icon size={16} aria-hidden /> {title}
                <span className="rounded-full bg-surface px-2 text-xs text-neutral-300">{list.length}</span>
              </h2>
              {orders === null ? (
                <div className="h-32 animate-pulse rounded-2xl bg-surface" />
              ) : list.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-surface-border p-6 text-center text-sm text-neutral-500">Sin pedidos</p>
              ) : (
                list.map((o) => (
                  <OrderCard key={o.id} order={o} onStatus={(s) => setStatus(o.id, s)} onCobrar={() => setCobrando(o.id)} onCancel={() => cancelar(o)} />
                ))
              )}
            </section>
          );
        })}
      </main>

      {cancelados.length > 0 && (
        <details className="mx-4 rounded-2xl border border-surface-border p-3">
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-bold text-danger">
            <XCircle size={16} aria-hidden /> CANCELADOS
            <span className="rounded-full bg-surface px-2 text-xs text-neutral-300">{cancelados.length}</span>
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {cancelados.map((o) => (
              <OrderCard key={o.id} order={o} onStatus={() => {}} onCobrar={() => setCobrando(o.id)} onCancel={() => {}} />
            ))}
          </div>
        </details>
      )}

      <footer className="p-4">
        <BasadoEnZuorden />
      </footer>

      {cobroOrder && (
        <Sheet title={`Orden #${cobroOrder.number} · ${mesaLabel(cobroOrder)}`} onClose={() => setCobrando(null)}>
          <CobroCodi order={cobroOrder} onOrder={upsert} businessName={businessName} />
        </Sheet>
      )}
      {showQrs && <MesasQr onClose={() => setShowQrs(false)} />}
    </div>
  );
}
