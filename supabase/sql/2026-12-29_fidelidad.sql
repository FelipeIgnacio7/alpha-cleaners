-- Fidelidad: cumpleaños y "trae un amigo". Los sellos se cuentan desde caja_trabajos, no necesitan tabla.
-- Ya aplicado en Supabase el 29-12-2026. SEGURIDAD PENDIENTE: políticas abiertas como el resto de la caja.
create table if not exists caja_cumpleanos (
  telefono text primary key,
  nombre text,
  dia int not null check (dia between 1 and 31),
  mes int not null check (mes between 1 and 12),
  created_at timestamptz not null default now()
);
create table if not exists caja_referidos (
  id uuid primary key default gen_random_uuid(),
  local_id int not null references locales(id),
  referidor_nombre text,
  referidor_telefono text,
  referidor_patente text,
  amigo_patente text not null,
  trabajo_id uuid not null references caja_trabajos(id) on delete cascade,
  canjeado_trabajo_id uuid references caja_trabajos(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists caja_referidos_tel_idx on caja_referidos (referidor_telefono);
create index if not exists caja_referidos_pat_idx on caja_referidos (referidor_patente);
alter table caja_cumpleanos enable row level security;
alter table caja_referidos enable row level security;
create policy abierto_temporal on caja_cumpleanos for all using (true) with check (true);
create policy abierto_temporal on caja_referidos for all using (true) with check (true);
