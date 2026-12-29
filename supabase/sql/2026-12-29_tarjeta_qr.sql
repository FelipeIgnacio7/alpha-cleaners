-- Ya aplicado en Supabase el 29-12-2026.
-- Buscar la tarjeta desde el QR del local: patente + últimos 4 dígitos del teléfono.
-- Máximo 5 intentos fallidos por patente cada 15 minutos, para que no se pueda adivinar.
create table if not exists caja_tarjeta_intentos (
  patente text not null,
  created_at timestamptz not null default now()
);
create index if not exists caja_tarjeta_intentos_idx on caja_tarjeta_intentos (patente, created_at);
alter table caja_tarjeta_intentos enable row level security;

create or replace function tarjeta_buscar(p_patente text, p_ultimos text) returns json language plpgsql security definer set search_path = public as $$
declare v_pat text := upper(regexp_replace(coalesce(p_patente, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if length(v_pat) not between 5 and 8 or coalesce(p_ultimos, '') !~ '^[0-9]{4}$' then return json_build_object('estado', 'no'); end if;
  delete from caja_tarjeta_intentos where created_at < now() - interval '1 day';
  if (select count(*) from caja_tarjeta_intentos where patente = v_pat and created_at > now() - interval '15 minutes') >= 5 then
    return json_build_object('estado', 'espera');
  end if;
  -- Vale el teléfono de cualquiera de sus visitas (un auto lo puede llevar más de una persona)
  if exists (select 1 from caja_trabajos where patente = v_pat and not anulado and right(fid_celular(telefono), 4) = p_ultimos)
     or (right(fid_telefono(v_pat), 4) = p_ultimos and exists (select 1 from caja_trabajos where patente = v_pat and not anulado)) then
    return json_build_object('estado', 'ok', 'token', tarjeta_token(v_pat));
  end if;
  insert into caja_tarjeta_intentos (patente) values (v_pat);
  return json_build_object('estado', 'no');
end $$;
grant execute on function tarjeta_buscar(text, text) to anon, authenticated;