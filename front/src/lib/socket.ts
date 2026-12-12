import { io, Socket } from 'socket.io-client';

const WS = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:4001';

/**
 * Socket al namespace /orders del backend (como useSocket de Zuorden).
 * Con token entra a la sala de cocina; sin token, el comensal se une a su orden.
 */
export function connectOrders(token?: string): Socket {
  return io(`${WS}/orders`, { transports: ['websocket'], auth: token ? { token } : undefined });
}
