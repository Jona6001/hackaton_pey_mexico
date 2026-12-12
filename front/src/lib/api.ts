/** Cliente del backend (back/). La API key de Pey nunca pasa por aquí. */

export type OrderStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'waiting' | 'paid' | 'expired';
export type PeyMethod = 'push' | 'qr' | 'link';

export interface OrderLine {
  variantId: string;
  productName: string;
  variantName: string;
  price: number;
  qty: number;
  notes?: string;
}

export interface Order {
  id: string;
  number: number;
  mesa: string | null;
  customerName: string | null;
  items: OrderLine[];
  total: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  pey: {
    method: PeyMethod | null;
    transactionId: string | null;
    codiId: string | null;
    phoneLast4: string | null;
    linkUrl: string | null;
    paidWith: 'CODI' | 'CARD' | null;
    expiresAt: string | null;
  };
  paidAt: string | null;
  createdAt: string;
}

export interface Variant {
  id: string;
  name: string;
  price: number;
}

export interface Product {
  id: string;
  categoryId: string;
  name: string;
  image: string | null;
  badge: string | null;
  variants: Variant[];
}

export interface Menu {
  businessName: string;
  maxAmount: number | null;
  categories: { id: string; name: string; icon: string | null }[];
  products: Product[];
}

export interface PagoResult {
  order: Order;
  qr: { image: string | null; string: string } | null;
}

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4001/api';
const TOKEN_KEY = 'zp_staff_token';

export const staffToken = {
  get: () => (typeof window === 'undefined' ? null : localStorage.getItem(TOKEN_KEY)),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function request<T>(path: string, opts: { method?: string; body?: unknown; staff?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = opts.staff ? staffToken.get() : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new ApiError('No hay conexión con el servidor.', 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = Array.isArray(data?.message) ? data.message[0] : data?.message;
    throw new ApiError(msg || 'Algo salió mal. Intenta de nuevo.', res.status);
  }
  return data as T;
}

export const api = {
  menu: () => request<Menu>('/menu'),
  createOrder: (body: { mesa?: string; customerName?: string; items: { variantId: string; qty: number; notes?: string }[] }) =>
    request<Order>('/orders', { method: 'POST', body }),
  getOrder: (id: string) => request<Order>(`/orders/${id}`),
  /** Cobro con Pey: push o QR CoDi, o link de pago (tarjeta). */
  pagar: (id: string, body: { method: 'push'; phone: string } | { method: 'qr' | 'link' }) =>
    request<PagoResult>(`/orders/${id}/pago`, { method: 'POST', body }),
  /** El comensal cancela su pedido (solo si la cocina no lo empezó y no está pagado). */
  cancelar: (id: string) => request<Order>(`/orders/${id}/cancelar`, { method: 'POST' }),
  login: (email: string, password: string) =>
    request<{ token: string; email: string }>('/auth/login', { method: 'POST', body: { email, password } }),
  staffOrders: () => request<Order[]>('/staff/orders', { staff: true }),
  staffCancelar: (id: string) => request<Order>(`/staff/orders/${id}/cancelar`, { method: 'POST', staff: true }),
  setStatus: (id: string, status: Exclude<OrderStatus, 'cancelled'>) =>
    request<Order>(`/staff/orders/${id}/status`, { method: 'PATCH', body: { status }, staff: true }),
};

export const money = (n: number) => `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const mesaLabel = (o: Pick<Order, 'mesa' | 'customerName'>) =>
  o.mesa ? `Mesa ${o.mesa}` : `Para llevar${o.customerName ? ` · ${o.customerName}` : ''}`;
