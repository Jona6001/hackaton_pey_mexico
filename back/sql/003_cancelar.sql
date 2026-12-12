-- Demo Zuorden × Pey: pedidos cancelados (para probar sin quedarse atorado).
-- Córrelo una vez en el SQL editor de Supabase, después de 002_pey_link.sql.
-- Solo cambia pey_orders.

alter table pey_orders drop constraint if exists pey_orders_status_check;
alter table pey_orders add constraint pey_orders_status_check
  check (status in ('pending', 'in_progress', 'completed', 'cancelled'));
