'use client';

/**
 * Pedido desde el QR de mesa. Menú, carrito y seguimiento recortados de Zuorden
 * (hooks/useClientePedido.ts, hooks/useCart.ts, ProductCardMobile,
 * OrderTrackingBar). Lo nuevo: pagar la orden vía Pey (CoDi o tarjeta).
 */
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ClipboardList, Flame, Minus, Package, Plus, ShoppingBag, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { api, mesaLabel, money, type Menu, type Order, type Product, type Variant } from '@/lib/api';
import { connectOrders } from '@/lib/socket';
import BasadoEnZuorden from './BasadoEnZuorden';
import CobroCodi from './CobroCodi';
import PaymentBadge from './PaymentBadge';
import Sheet from './Sheet';

interface CartLine {
  variantId: string;
  productName: string;
  variantName: string;
  price: number;
  qty: number;
  notes: string;
}

const ORDER_KEY = 'zp_order';

export default function MenuCliente({ mesa }: { mesa: string | null }) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cat, setCat] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [picking, setPicking] = useState<Product | null>(null);
  const [name, setName] = useState('');
  const [sending, setSending] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);

  const loadMenu = () => {
    setError(null);
    api
      .menu()
      .then((m) => {
        setMenu(m);
        setCat(m.categories[0]?.id ?? null);
      })
      .catch((e: Error) => setError(e.message));
  };

  useEffect(() => {
    loadMenu();
    // Si recarga la página, sigue viendo su orden.
    const id = localStorage.getItem(ORDER_KEY);
    if (id) api.getOrder(id).then(setOrder).catch(() => localStorage.removeItem(ORDER_KEY));
  }, []);

  // Seguimiento en vivo: socket a la sala de la orden + polling de respaldo.
  const orderId = order?.id;
  const done =
    (order?.paymentStatus === 'paid' && order?.status === 'completed') ||
    (order?.status === 'cancelled' && order?.paymentStatus !== 'waiting');
  useEffect(() => {
    if (!orderId) return;
    const socket = connectOrders();
    socket.on('connect', () => socket.emit('joinOrder', orderId));
    socket.on('orderUpdated', (o: Order) => o.id === orderId && setOrder(o));
    const poll = done ? undefined : setInterval(() => api.getOrder(orderId).then(setOrder).catch(() => {}), 5000);
    return () => {
      clearInterval(poll);
      socket.disconnect();
    };
  }, [orderId, done]);

  // Aviso al confirmarse el pago.
  const prevPay = useRef(order?.paymentStatus);
  useEffect(() => {
    if (prevPay.current === 'waiting' && order?.paymentStatus === 'paid') toast.success('¡Pago confirmado! Gracias.');
    if (prevPay.current === 'waiting' && order?.paymentStatus === 'expired') toast.error('El cobro expiró sin pago.');
    prevPay.current = order?.paymentStatus;
  }, [order?.paymentStatus]);

  // Aviso al cancelarse (desde aquí o desde cocina).
  const prevStatus = useRef(order?.status);
  useEffect(() => {
    if (prevStatus.current && prevStatus.current !== 'cancelled' && order?.status === 'cancelled') toast.info('Pedido cancelado');
    prevStatus.current = order?.status;
  }, [order?.status]);

  const add = (p: Product, v: Variant) => {
    setCart((c) => {
      const i = c.findIndex((l) => l.variantId === v.id);
      if (i >= 0) return c.map((l, j) => (j === i ? { ...l, qty: Math.min(20, l.qty + 1) } : l));
      return [...c, { variantId: v.id, productName: p.name, variantName: v.name, price: v.price, qty: 1, notes: '' }];
    });
    setPicking(null);
    toast.success(`${p.name} agregado`, { duration: 1200 });
  };
  const setQty = (variantId: string, delta: number) =>
    setCart((c) => c.map((l) => (l.variantId === variantId ? { ...l, qty: Math.min(20, l.qty + delta) } : l)).filter((l) => l.qty > 0));
  const setNotes = (variantId: string, notes: string) => setCart((c) => c.map((l) => (l.variantId === variantId ? { ...l, notes } : l)));

  const count = cart.reduce((s, l) => s + l.qty, 0);
  const total = Math.round(cart.reduce((s, l) => s + l.price * l.qty, 0) * 100) / 100;

  const send = async () => {
    if (!mesa && !name.trim()) {
      toast.error('Escribe tu nombre para llamarte cuando esté listo.');
      return;
    }
    setSending(true);
    try {
      const o = await api.createOrder({
        mesa: mesa ?? undefined,
        customerName: name.trim() || undefined,
        items: cart.map((l) => ({ variantId: l.variantId, qty: l.qty, notes: l.notes.trim() || undefined })),
      });
      localStorage.setItem(ORDER_KEY, o.id);
      setOrder(o);
      setCart([]);
      setCartOpen(false);
      toast.success('¡Pedido enviado a cocina!');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  const newOrder = () => {
    localStorage.removeItem(ORDER_KEY);
    setOrder(null);
  };

  const products = menu?.products.filter((p) => !cat || p.categoryId === cat) ?? [];

  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-surface-border bg-neutral-900/95 px-4 py-3 backdrop-blur">
        <Link href="/" aria-label="Inicio" className="shrink-0">
          <img src="/images/logo.webp" alt="" className="logo-shadow h-9 w-9 object-contain" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold text-neutral-50">{menu?.businessName ?? 'Menú'}</h1>
          <BasadoEnZuorden compact />
        </div>
        <span className="shrink-0 rounded-full bg-primary/15 px-3 py-1 text-sm font-bold text-primary-light">
          {mesa ? `Mesa ${mesa}` : 'Para llevar'}
        </span>
      </header>

      <main className="flex-1 px-4 pb-28 pt-4">
        {order ? (
          <Seguimiento order={order} onOrder={setOrder} businessName={menu?.businessName} onNew={newOrder} />
        ) : error ? (
          <div className="glass-card p-6 text-center">
            <p className="mb-3 text-neutral-300">{error}</p>
            <button type="button" onClick={loadMenu} className="btn-primary px-5 py-2">
              Reintentar
            </button>
          </div>
        ) : !menu ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-busy="true" aria-label="Cargando menú">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="aspect-[3/4] animate-pulse rounded-xl bg-surface" />
            ))}
          </div>
        ) : (
          <>
            <nav className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4" aria-label="Categorías">
              {menu.categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCat(c.id)}
                  aria-pressed={cat === c.id}
                  className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors ${
                    cat === c.id ? 'border-primary/40 bg-primary/15 text-primary-light' : 'border-surface-border bg-surface text-neutral-400 hover:text-neutral-50'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </nav>

            {products.length === 0 ? (
              <p className="py-10 text-center text-neutral-400">No hay productos en esta categoría.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {products.map((p) => (
                  <ProductCard key={p.id} product={p} onPick={() => (p.variants.length > 1 ? setPicking(p) : add(p, p.variants[0]))} />
                ))}
              </div>
            )}
          </>
        )}

        <div className="mt-8 space-y-3">
          <BasadoEnZuorden />
          <p className="text-center text-sm text-neutral-500">
            <Link href="/" className="underline hover:text-neutral-300">
              Inicio
            </Link>
            {' · '}
            <Link href="/login" className="underline hover:text-neutral-300">
              ¿Eres staff? Entra a cocina
            </Link>
          </p>
        </div>
      </main>

      {/* Barra del carrito */}
      {!order && count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-3xl p-4">
          <button type="button" onClick={() => setCartOpen(true)} className="btn-primary flex w-full items-center justify-between px-5 py-3.5 shadow-2xl">
            <span className="flex items-center gap-2">
              <ShoppingBag size={18} aria-hidden /> Ver pedido ({count})
            </span>
            <span>{money(total)}</span>
          </button>
        </div>
      )}

      {/* Hoja: elegir variante */}
      {picking && (
        <Sheet title={picking.name} onClose={() => setPicking(null)}>
          <div className="space-y-2">
            {picking.variants.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => add(picking, v)}
                className="flex w-full items-center justify-between rounded-xl border-2 border-surface-border bg-neutral-900 px-4 py-3 text-left hover:border-primary"
              >
                <span className="font-semibold text-neutral-50">{v.name}</span>
                <span className="font-bold text-primary-light">{money(v.price)}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {/* Hoja: carrito */}
      {cartOpen && (
        <Sheet title="Tu pedido" onClose={() => setCartOpen(false)}>
          <ul className="max-h-[45dvh] space-y-3 overflow-y-auto">
            {cart.map((l) => (
              <li key={l.variantId} className="rounded-xl border border-surface-border bg-neutral-900 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-neutral-50">{l.productName}</p>
                    {l.variantName !== l.productName && <p className="text-xs text-neutral-400">{l.variantName}</p>}
                  </div>
                  <p className="font-bold text-neutral-50">{money(l.price * l.qty)}</p>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <button type="button" aria-label="Quitar uno" onClick={() => setQty(l.variantId, -1)} className="btn-outline p-1.5">
                    <Minus size={14} />
                  </button>
                  <span className="w-6 text-center font-bold">{l.qty}</span>
                  <button type="button" aria-label="Agregar uno" onClick={() => setQty(l.variantId, 1)} className="btn-outline p-1.5">
                    <Plus size={14} />
                  </button>
                  <input
                    value={l.notes}
                    onChange={(e) => setNotes(l.variantId, e.target.value.slice(0, 140))}
                    placeholder="Nota (sin cebolla…)"
                    aria-label={`Nota para ${l.productName}`}
                    className="ml-1 min-w-0 flex-1 rounded-lg border border-surface-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-primary"
                  />
                </div>
              </li>
            ))}
          </ul>

          {!mesa && (
            <label className="mt-4 block">
              <span className="mb-1 block text-sm text-neutral-300">Tu nombre</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 60))}
                autoComplete="given-name"
                className="w-full rounded-xl border-2 border-surface-border bg-neutral-900 px-3 py-2 outline-none focus:border-primary"
              />
            </label>
          )}

          <div className="mt-4 flex items-center justify-between text-lg font-bold">
            <span>Total</span>
            <span>{money(total)}</span>
          </div>
          {menu?.maxAmount != null && total > menu.maxAmount && (
            <p className="mt-1 text-xs text-tertiary">
              Demo: el cobro CoDi de prueba acepta hasta {money(menu.maxAmount)}. Usa productos de $0.01.
            </p>
          )}
          <button type="button" onClick={send} disabled={sending || count === 0} className="btn-primary mt-4 w-full py-3.5">
            {sending ? 'Enviando…' : 'Enviar a cocina'}
          </button>
        </Sheet>
      )}
    </div>
  );
}

function ProductCard({ product, onPick }: { product: Product; onPick: () => void }) {
  const from = product.variants[0];
  return (
    <button
      type="button"
      onClick={onPick}
      className="relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-surface-border bg-surface text-left outline-none transition-transform duration-100 focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.96]"
    >
      <span className="block aspect-square w-full overflow-hidden bg-neutral-800/60">
        {product.image ? (
          <img src={product.image} alt="" className="h-full w-full object-cover" draggable={false} />
        ) : (
          <span className="flex h-full w-full items-center justify-center">
            <Package className="text-neutral-600" aria-hidden />
          </span>
        )}
      </span>
      {product.badge && <span className="absolute left-2 top-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-white">{product.badge}</span>}
      <span className="flex flex-col gap-0.5 p-2.5 pr-9">
        <span className="line-clamp-2 text-sm font-semibold leading-tight text-neutral-50">{product.name}</span>
        <span className="text-sm font-extrabold text-primary-light">
          {product.variants.length > 1 ? 'desde ' : ''}
          {money(from.price)}
        </span>
      </span>
      <span aria-hidden className="absolute bottom-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-white">
        <Plus size={14} />
      </span>
    </button>
  );
}

const STEPS = [
  { status: 'pending', label: 'Recibido', Icon: ClipboardList },
  { status: 'in_progress', label: 'Preparando', Icon: Flame },
  { status: 'completed', label: 'Listo', Icon: CheckCircle2 },
] as const;

function Seguimiento({
  order,
  onOrder,
  businessName,
  onNew,
}: {
  order: Order;
  onOrder: (o: Order) => void;
  businessName?: string;
  onNew: () => void;
}) {
  const [cancelling, setCancelling] = useState(false);
  const current = STEPS.findIndex((s) => s.status === order.status);
  const cancelled = order.status === 'cancelled';
  const canCancel = order.status === 'pending' && order.paymentStatus !== 'paid';

  const cancelar = async () => {
    const aviso =
      order.paymentStatus === 'waiting'
        ? '¿Cancelar tu pedido? Hay un cobro en espera: si ya lo aprobaste en tu banco, no lo canceles.'
        : '¿Cancelar tu pedido?';
    if (!window.confirm(aviso)) return;
    setCancelling(true);
    try {
      onOrder(await api.cancelar(order.id));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="glass-card p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-neutral-50">
            Orden #{order.number} · {mesaLabel(order)}
          </h2>
          <PaymentBadge status={order.paymentStatus} />
        </div>
        {cancelled ? (
          <p className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 font-semibold text-danger">
            <XCircle size={18} aria-hidden /> Pedido cancelado
          </p>
        ) : (
        <ol className="grid grid-cols-3 gap-2" aria-label="Estado de tu pedido">
          {STEPS.map(({ status, label, Icon }, i) => (
            <li
              key={status}
              aria-current={i === current ? 'step' : undefined}
              className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2 text-xs font-semibold ${
                i < current
                  ? 'border-secondary/30 text-secondary'
                  : i === current
                    ? 'border-primary bg-primary/15 text-primary-light'
                    : 'border-surface-border text-neutral-500'
              }`}
            >
              <Icon size={18} aria-hidden />
              {label}
            </li>
          ))}
        </ol>
        )}
        <ul className="mt-4 space-y-1 text-sm">
          {order.items.map((l, i) => (
            <li key={i} className="flex justify-between gap-2 text-neutral-300">
              <span>
                {l.qty} × {l.productName}
                {l.variantName !== l.productName ? ` (${l.variantName})` : ''}
                {l.notes && <span className="block text-xs text-neutral-500">“{l.notes}”</span>}
              </span>
              <span>{money(l.price * l.qty)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex justify-between border-t border-surface-border pt-2 font-bold text-neutral-50">
          <span>Total</span>
          <span>{money(order.total)}</span>
        </div>
      </section>

      {(!cancelled || order.paymentStatus === 'paid') && (
        <section className="glass-card p-4">
          {order.paymentStatus !== 'paid' && <h2 className="mb-3 text-base font-bold text-neutral-50">Paga tu cuenta con Pey</h2>}
          <CobroCodi order={order} onOrder={onOrder} businessName={businessName} />
        </section>
      )}

      {(order.paymentStatus === 'paid' || cancelled) && (
        <button type="button" onClick={onNew} className="btn-primary w-full py-3">
          Hacer otro pedido
        </button>
      )}
      {canCancel && (
        <button
          type="button"
          onClick={cancelar}
          disabled={cancelling}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-danger/50 py-3 font-semibold text-danger transition-colors hover:bg-danger/10 disabled:opacity-50"
        >
          <XCircle size={18} aria-hidden /> {cancelling ? 'Cancelando…' : 'Cancelar pedido'}
        </button>
      )}
      {!cancelled && !canCancel && order.paymentStatus !== 'paid' && (
        <p className="text-center text-xs text-neutral-500">La cocina ya empezó tu pedido. Para cancelarlo, pídelo al staff.</p>
      )}
    </div>
  );
}
