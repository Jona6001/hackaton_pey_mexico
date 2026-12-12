import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { StaffGuard } from '../auth/staff.guard';
import { CreateOrderDto, PagoDto, StatusDto } from './orders.dto';
import { OrdersService } from './orders.service';

/** Público: lo usa el comensal desde el QR de mesa, sin sesión. */
@Controller()
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get('menu')
  menu() {
    return this.orders.menu();
  }

  @Post('orders')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  create(@Body() dto: CreateOrderDto) {
    return this.orders.create(dto);
  }

  @Get('orders/:id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.findOne(id);
  }

  /** Cobro con Pey: push o QR CoDi, o link de pago (tarjeta). El monto sale de la orden. */
  @Post('orders/:id/pago')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  pagar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PagoDto) {
    return this.orders.startPayment(id, dto.method, dto.phone);
  }

  /** El comensal cancela su pedido mientras la cocina no lo empieza y no está pagado. */
  @Post('orders/:id/cancelar')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  cancelar(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.cancel(id, 'cliente');
  }
}

/** Cocina: requiere la sesión de staff. */
@Controller('staff/orders')
@UseGuards(StaffGuard)
export class StaffOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  list() {
    return this.orders.listRecent();
  }

  @Patch(':id/status')
  status(@Param('id', ParseUUIDPipe) id: string, @Body() dto: StatusDto) {
    return this.orders.updateStatus(id, dto.status);
  }

  /** Cocina cancela cualquier pedido que no esté pagado. */
  @Post(':id/cancelar')
  cancelar(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.cancel(id, 'staff');
  }
}
