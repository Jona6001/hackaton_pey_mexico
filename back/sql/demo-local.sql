-- Base de demo para probar la app en tu computadora.
-- `docker compose up -d` la carga sola. Sin Docker, córrela una vez en un
-- Postgres 13+ vacío: el SQL editor de un proyecto nuevo de Supabase, o psql:
--   psql -v ON_ERROR_STOP=1 "postgresql://postgres:postgres@localhost:5432/postgres" -f back/sql/demo-local.sql
--
-- Crea las tablas que lee la demo (copias mínimas de las de Zuorden), la tabla
-- de pedidos pey_orders y "Taquería Demo" con productos de $0.01.
-- Si la base ya tiene una tabla businesses, se detiene sin cambiar nada.

begin;

do $$
begin
  if to_regclass('businesses') is not null then
    raise exception 'Esta base ya tiene la tabla businesses. demo-local.sql es solo para una base vacía de prueba.';
  end if;
end $$;

create table businesses (
  id   uuid primary key,
  name varchar(120) not null
);

create table categories (
  id          uuid primary key,
  business_id uuid not null references businesses (id),
  name        varchar(80) not null,
  icon        varchar(40)
);

create table products (
  id          uuid primary key,
  business_id uuid not null references businesses (id),
  category_id uuid not null references categories (id),
  name        varchar(120) not null,
  image       varchar(300),
  badge       varchar(40)
);

create table product_variants (
  id         uuid primary key,
  product_id uuid not null references products (id),
  name       varchar(80) not null,
  price      numeric(10,2) not null check (price > 0)
);

-- Pedidos de la demo con su cobro de Pey (misma tabla que la app desplegada).
create table pey_orders (
  id                 uuid primary key default gen_random_uuid(),
  number             serial not null,
  business_id        uuid not null,
  table_label        varchar(20),            -- null = para llevar
  customer_name      varchar(60),
  items              jsonb not null,         -- copia de nombre, variante y precio al pedir
  total              numeric(10,2) not null check (total > 0),
  status             varchar(12) not null default 'pending'
                     check (status in ('pending', 'in_progress', 'completed', 'cancelled')),
  payment_status     varchar(10) not null default 'unpaid'
                     check (payment_status in ('unpaid', 'waiting', 'paid', 'expired')),
  pey_method         varchar(4) check (pey_method in ('push', 'qr', 'link')),
  pey_transaction_id varchar(64),
  pey_codi_id        varchar(64),
  pey_link_url       varchar(300),
  pey_paid_with      varchar(8),
  pey_phone_last4    varchar(4),             -- solo los últimos 4 dígitos del celular
  pey_expires_at     timestamptz,
  paid_at            timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index pey_orders_payment_status_idx on pey_orders (payment_status);
create index pey_orders_business_created_idx on pey_orders (business_id, created_at);

-- Negocio de demo: su id es el BUSINESS_ID de back/.env.example.
insert into businesses (id, name) values
  ('de000000-0000-4000-8000-000000000001', 'Taquería Demo');

insert into categories (id, business_id, name) values
  ('de000000-0000-4000-8000-0000000000c1', 'de000000-0000-4000-8000-000000000001', 'Tacos'),
  ('de000000-0000-4000-8000-0000000000c2', 'de000000-0000-4000-8000-000000000001', 'Bebidas');

insert into products (id, business_id, category_id, name, badge) values
  ('de000000-0000-4000-8000-0000000000a1', 'de000000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000c1', 'Taco al pastor', 'Favorito'),
  ('de000000-0000-4000-8000-0000000000a2', 'de000000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000c1', 'Quesadilla', null),
  ('de000000-0000-4000-8000-0000000000a3', 'de000000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000c2', 'Agua fresca', null),
  ('de000000-0000-4000-8000-0000000000a4', 'de000000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000c2', 'Refresco', null);

-- Precios de $0.01: los cobros de prueba con Pey son reales.
insert into product_variants (id, product_id, name, price) values
  ('de000000-0000-4000-8000-0000000000b1', 'de000000-0000-4000-8000-0000000000a1', 'Taco al pastor', 0.01),
  ('de000000-0000-4000-8000-0000000000b2', 'de000000-0000-4000-8000-0000000000a2', 'Queso', 0.01),
  ('de000000-0000-4000-8000-0000000000b3', 'de000000-0000-4000-8000-0000000000a2', 'Queso y champiñones', 0.02),
  ('de000000-0000-4000-8000-0000000000b4', 'de000000-0000-4000-8000-0000000000a3', 'Horchata', 0.01),
  ('de000000-0000-4000-8000-0000000000b5', 'de000000-0000-4000-8000-0000000000a3', 'Jamaica', 0.01),
  ('de000000-0000-4000-8000-0000000000b6', 'de000000-0000-4000-8000-0000000000a4', 'Refresco', 0.01);

commit;
