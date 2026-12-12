-- Demo Zuorden × Pey: link de pago de Pey (tarjeta) como tercer método.
-- Córrelo una vez en el SQL editor de Supabase, después de 001_pey_orders.sql.
-- Solo cambia pey_orders.

alter table pey_orders drop constraint if exists pey_orders_pey_method_check;
alter table pey_orders add constraint pey_orders_pey_method_check
  check (pey_method in ('push', 'qr', 'link'));

alter table pey_orders add column if not exists pey_link_url  varchar(300); -- URL de la página de pago de Pey
alter table pey_orders add column if not exists pey_paid_with varchar(8);   -- CODI o CARD, según Pey
