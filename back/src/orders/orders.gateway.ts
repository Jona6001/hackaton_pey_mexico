/**
 * Tiempo real, basado en OrdersGateway de Zuorden (namespace /orders).
 * - Sala `staff`: cocina, entra solo con el JWT de la sesión de cocina y sale al vencer.
 * - Sala `order:{id}`: el comensal sigue su propio pedido.
 */
import type { IncomingMessage } from 'http';
import { JwtService } from '@nestjs/jwt';
import { ConnectedSocket, MessageBody, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import type { OrderView } from './orders.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Solo páginas del front (CORS_ORIGIN) pueden abrir el socket desde un navegador.
 * Sin cabecera Origin (scripts, no navegadores) se deja pasar: igual necesitan el
 * JWT para la sala de cocina o el id del pedido para su sala.
 */
function allowRequest(req: IncomingMessage, cb: (err: string | null | undefined, ok: boolean) => void) {
  const origin = req.headers.origin;
  const allowed = (process.env.CORS_ORIGIN ?? 'http://localhost:7001').split(',').map((s) => s.trim());
  cb(null, !origin || allowed.includes(origin));
}

@WebSocketGateway({ namespace: '/orders', transports: ['websocket'], allowRequest })
export class OrdersGateway {
  @WebSocketServer()
  server: Server;

  constructor(private readonly jwt: JwtService) {}

  @SubscribeMessage('joinStaff')
  joinStaff(@ConnectedSocket() client: Socket) {
    const token: unknown = client.handshake.auth?.token;
    let exp: number | undefined;
    try {
      if (typeof token !== 'string') throw new Error();
      const payload = this.jwt.verify<{ role?: string; exp?: number }>(token);
      if (payload.role !== 'staff') throw new Error();
      exp = payload.exp;
    } catch {
      return this.kick(client);
    }
    client.join('staff');
    // Al vencer el token deja de recibir pedidos; el front lo manda al login.
    clearTimeout(client.data.expiry);
    if (exp) {
      client.data.expiry = setTimeout(() => this.kick(client), Math.max(0, exp * 1000 - Date.now()));
      client.once('disconnect', () => clearTimeout(client.data.expiry));
    }
  }

  @SubscribeMessage('joinOrder')
  joinOrder(@ConnectedSocket() client: Socket, @MessageBody() orderId: unknown) {
    if (typeof orderId === 'string' && UUID.test(orderId)) client.join(`order:${orderId}`);
  }

  emit(event: 'newOrder' | 'orderUpdated', order: OrderView) {
    this.server.to('staff').emit(event, order);
    this.server.to(`order:${order.id}`).emit('orderUpdated', order);
  }

  private kick(client: Socket) {
    client.emit('unauthorized');
    client.disconnect(true);
  }
}
