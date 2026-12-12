/**
 * Tablas de Zuorden que la demo solo LEE (copias recortadas de
 * Zuorden/backend/src/entities). Nunca se escriben desde aquí.
 *
 * ⚠️ Por eso `synchronize` está fijo en false en app.module.ts: estas entidades
 * no tienen todas las columnas de producción y un synchronize las borraría.
 */
import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryColumn } from 'typeorm';

@Entity('businesses')
export class Business {
  @PrimaryColumn('uuid')
  id: string;

  @Column()
  name: string;
}

@Entity('categories')
export class Category {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ name: 'business_id' })
  businessId: string;

  @Column()
  name: string;

  @Column({ type: 'varchar', nullable: true })
  icon: string | null;
}

@Entity('products')
export class Product {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ name: 'business_id' })
  businessId: string;

  @Column({ name: 'category_id' })
  categoryId: string;

  @Column()
  name: string;

  @Column({ type: 'varchar', nullable: true })
  image: string | null;

  @Column({ type: 'varchar', nullable: true })
  badge: string | null;

  @OneToMany(() => ProductVariant, (v) => v.product)
  variants: ProductVariant[];
}

@Entity('product_variants')
export class ProductVariant {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ name: 'product_id' })
  productId: string;

  @Column()
  name: string;

  // Postgres regresa decimal como string.
  @Column('decimal', { precision: 10, scale: 2, transformer: { to: (v: number) => v, from: (v: string) => Number(v) } })
  price: number;

  @ManyToOne(() => Product, (p) => p.variants)
  @JoinColumn({ name: 'product_id' })
  product: Product;
}
