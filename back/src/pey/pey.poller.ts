/**
 * Revisa cada 3 s los cobros en espera y reacciona al resultado de Pey:
 * PAID → orden pagada y aviso en vivo a cocina y al comensal.
 * ponytail: el webhook `codi.pn.payment_received` de Pey evitaría el polling.
 */
import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PeyOrder } from '../entities/pey-order.entity';
import { OrdersService } from '../orders/orders.service';
import { PeyService } from './pey.service';

/** Margen tras la expiración por si el pago llega justo al final. */
const GRACE_MS = 30_000;

@Injectable()
export class PeyPoller {
  private readonly log = new Logger('PeyPoller');
  private running = false;
  private lastError = ''; // para no repetir el mismo aviso cada 3 s

  constructor(
    private readonly orders: OrdersService,
    private readonly pey: PeyService,
  ) {}

  @Interval(3000)
  async tick() {
    if (this.running) return; // la vuelta anterior sigue en curso
    this.running = true;
    try {
      for (const order of await this.orders.waiting()) {
        await this.check(order).catch((err) => this.log.warn(`Orden ${order.number}: ${(err as Error).message}`));
      }
      this.lastError = '';
    } catch (err) {
      const msg = (err as Error).message;
      if (msg !== this.lastError) {
        const hint = msg.includes('pey_orders') ? ' → falta la tabla pey_orders (en local: back/sql/demo-local.sql)' : '';
        this.log.warn(`No se pudieron leer los cobros en espera: ${msg}${hint}`);
      }
      this.lastError = msg;
    } finally {
      this.running = false;
    }
  }

  private async check(order: PeyOrder) {
    let paid: { at: Date; with: 'CODI' | 'CARD'; transactionId?: string } | null = null;
    const when = (unix?: number) => (unix ? new Date(unix * 1000) : new Date());

    if (order.peyMethod === 'push' && order.peyTransactionId) {
      const tx = await this.pey.getTransaction(order.peyTransactionId);
      if (tx.status === 'PAID') paid = { at: when(tx.datePaid), with: 'CODI' };
    } else if (order.peyMethod === 'qr' && order.peyCodiId) {
      const amount = await this.pey.getQrPaidAmount(order.peyCodiId);
      if (amount + 0.001 >= order.total) paid = { at: new Date(), with: 'CODI' };
    } else if (order.peyMethod === 'link' && order.peyCodiId) {
      const link = await this.pey.getLink(order.peyCodiId);
      if (link.status === 'PAID') {
        const tx = link.transactions?.[0];
        paid = { at: when(tx?.datePaid), with: tx?.paymentMethod ?? 'CARD', transactionId: tx?.transactionId ?? tx?.id };
      }
    }

    if (paid) {
      this.log.log(`Orden ${order.number} pagada vía Pey (${order.peyMethod}, ${paid.with})`);
      return this.orders.markPaid(order.id, paid);
    }
    if (order.peyExpiresAt && Date.now() > order.peyExpiresAt.getTime() + GRACE_MS) {
      return this.orders.markExpired(order.id);
    }
  }
}
