/** Pedido de la demo con su cobro de Pey. Tabla nueva (esquema en sql/demo-local.sql). */
import { Column, CreateDateColumn, Entity, Generated, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/** Flujo de cocina. Aparte, `cancelled` solo se pone con "Cancelar pedido". */
export const ORDER_STATUSES = ['pending', 'in_progress', 'completed'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number] | 'cancelled';
/** unpaid → waiting (cobro enviado a Pey) → paid | expired (se puede reintentar). */
export type PaymentStatus = 'unpaid' | 'waiting' | 'paid' | 'expired';
/** push y qr son CoDi; link es la página de pago de Pey (tarjeta o CoDi). */
export const PEY_METHODS = ['push', 'qr', 'link'] as const;
export type PeyMethod = (typeof PEY_METHODS)[number];

export interface OrderLine {
  variantId: string;
  productName: string;
  variantName: string;
  price: number;
  qty: number;
  notes?: string;
}

@Entity('pey_orders')
export class PeyOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'int' })
  @Generated('increment')
  number: number;

  @Column({ name: 'business_id', type: 'uuid' })
  businessId: string;

  @Column({ name: 'table_label', type: 'varchar', length: 20, nullable: true })
  tableLabel: string | null;

  @Column({ name: 'customer_name', type: 'varchar', length: 60, nullable: true })
  customerName: string | null;

  @Column({ type: 'jsonb' })
  items: OrderLine[];

  @Column('numeric', { precision: 10, scale: 2, transformer: { to: (v: number) => v, from: (v: string) => Number(v) } })
  total: number;

  @Column({ type: 'varchar', length: 12, default: 'pending' })
  status: OrderStatus;

  @Column({ name: 'payment_status', type: 'varchar', length: 10, default: 'unpaid' })
  paymentStatus: PaymentStatus;

  @Column({ name: 'pey_method', type: 'varchar', length: 4, nullable: true })
  peyMethod: PeyMethod | null;

  @Column({ name: 'pey_transaction_id', type: 'varchar', length: 64, nullable: true })
  peyTransactionId: string | null;

  @Column({ name: 'pey_codi_id', type: 'varchar', length: 64, nullable: true })
  peyCodiId: string | null;

  @Column({ name: 'pey_phone_last4', type: 'varchar', length: 4, nullable: true })
  peyPhoneLast4: string | null;

  /** link: URL de la página de pago de Pey. */
  @Column({ name: 'pey_link_url', type: 'varchar', length: 300, nullable: true })
  peyLinkUrl: string | null;

  /** Con qué se pagó al final, según Pey: CODI o CARD. */
  @Column({ name: 'pey_paid_with', type: 'varchar', length: 8, nullable: true })
  peyPaidWith: string | null;

  @Column({ name: 'pey_expires_at', type: 'timestamptz', nullable: true })
  peyExpiresAt: Date | null;

  @Column({ name: 'paid_at', type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
