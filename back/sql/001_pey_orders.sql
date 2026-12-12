-- Demo Zuorden × Pey: pedidos de mesa cobrados con CoDi.
-- Córrelo una vez en el SQL editor de Supabase (misma base que Zuorden).
-- No toca ninguna tabla de Zuorden: solo crea pey_orders.

create table if not exists pey_orders (
  id                 uuid primary key default gen_random_uuid(),
  number             serial not null,
  business_id        uuid not null,
  table_label        varchar(20),            -- null = para llevar
  customer_name      varchar(60),
  -- Copia de nombre, variante y precio al momento de pedir (igual que order_items
  -- de Zuorden), para que editar el menú no reescriba el pedido.
  items              jsonb not null,
  total              numeric(10,2) not null check (total > 0),
  status             varchar(12) not null default 'pending'
                     check (status in ('pending', 'in_progress', 'completed', 'cancelled')),
  payment_status     varchar(10) not null default 'unpaid'
                     check (payment_status in ('unpaid', 'waiting', 'paid', 'expired')),
  pey_method         varchar(4) check (pey_method in ('push', 'qr', 'link')),
  pey_transaction_id varchar(64),            -- push: transactionId de Pey
  pey_codi_id        varchar(64),            -- push: folio CoDi · qr: id del QR · link: id del link
  pey_link_url       varchar(300),           -- link: URL de la página de pago de Pey
  pey_paid_with      varchar(8),             -- CODI o CARD, según Pey
  pey_phone_last4    varchar(4),             -- solo los últimos 4 dígitos del celular
  pey_expires_at     timestamptz,
  paid_at            timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index if not exists pey_orders_payment_status_idx on pey_orders (payment_status);
create index if not exists pey_orders_business_created_idx on pey_orders (business_id, created_at);

-- Sin políticas: la clave anónima de Supabase no puede leerla. El backend entra
-- con DATABASE_URL (dueño de la tabla), al que RLS no le aplica.
alter table pey_orders enable row level security;
