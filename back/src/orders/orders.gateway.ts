/**
 * Tiempo real, basado en OrdersGateway de Zuorden (namespace /orders).
 * - Sala `staff`: cocina, entra solo con el JWT de la sesión de cocina.
 * - Sala `order:{id}`: el comensal sigue su propio pedido.
 */
import { JwtService } from '@nestjs/jwt';
import { ConnectedSocket, MessageBody, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import type { OrderView } from './orders.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@WebSocketGateway({ cors: { origin: '*' }, namespace: '/orders' })
export class OrdersGateway {
  @WebSocketServer()
  server: Server;

  constructor(private readonly jwt: JwtService) {}

  @SubscribeMessage('joinStaff')
  joinStaff(@ConnectedSocket() client: Socket) {
    const token: unknown = client.handshake.auth?.token;
    try {
      if (typeof token !== 'string' || this.jwt.verify<{ role?: string }>(token).role !== 'staff') throw new Error();
      client.join('staff');
    } catch {
      client.emit('unauthorized');
      client.disconnect(true);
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
}
