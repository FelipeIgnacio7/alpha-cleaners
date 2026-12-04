-- Inventario de productos que se venden en la caja (aromatizantes, plumillas, bebidas, etc.). 04-12-2026.
-- Solo se anotan compras, conteos y salidas sin venta: lo vendido se calcula desde caja_trabajos.items,
-- así que anular o editar un trabajo corrige el stock solo. Idempotente; no modifica tablas existentes.
-- SEGURIDAD PENDIENTE: política abierta, igual que el resto de la caja.

create table if not exists caja_inventario (
  id uuid primary key default gen_random_uuid(),
  local_id int not null references locales(id),
  servicio_id bigint not null references caja_servicios(id),
  tipo text not null check (tipo in ('conteo', 'compra', 'salida')),
  cantidad numeric not null check (cantidad >= 0),
  diferencia numeric,          -- solo conteos: contado menos lo que debía haber (null en el primer conteo)
  costo_total numeric,         -- solo compras (opcional)
  nota text,
  fecha date not null,
  anulado boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists caja_inventario_local_idx on caja_inventario (local_id, servicio_id, created_at);

alter table caja_inventario enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'caja_inventario' and policyname = 'abierto_temporal') then
    create policy abierto_temporal on caja_inventario for all using (true) with check (true);
  end if;
end $$;
