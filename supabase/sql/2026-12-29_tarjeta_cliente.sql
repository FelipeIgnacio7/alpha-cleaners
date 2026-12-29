-- Ya aplicado en Supabase el 29-12-2026.
-- Tarjeta de sellos del cliente (página /tarjeta/<token>) y aviso de cumpleaños.
-- caja_tarjetas NO tiene políticas: solo se llega a ella por las funciones, que devuelven lo mínimo
-- (primer nombre, patente y beneficios; nunca teléfono ni apellido).
alter table caja_cumpleanos add column if not exists avisado_en date;

create table if not exists caja_tarjetas (
  token text primary key default substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 1, 24),
  patente text not null unique,
  created_at timestamptz not null default now()
);
alter table caja_tarjetas enable row level security;

create or replace function fid_celular(t text) returns text language sql immutable set search_path = '' as $$
  select case when r ~ '^569[0-9]{8}$' then r end from (
    select case when length(d) = 8 then '569' || d when length(d) = 9 and d like '9%' then '56' || d else d end as r
    from (select regexp_replace(coalesce(t, ''), '\D', '', 'g') as d) a) b
$$;

create or replace function fid_telefono(p_patente text) returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select fid_celular(telefono) from caja_trabajos where patente = p_patente and not anulado and fid_celular(telefono) is not null order by created_at desc limit 1),
    (select fid_celular(telefono) from patente_telefono where patente = p_patente and fid_celular(telefono) is not null limit 1))
$$;

create or replace function tarjeta_token(p_patente text) returns text language plpgsql security definer set search_path = public as $$
declare v_pat text := upper(regexp_replace(coalesce(p_patente, ''), '[^A-Za-z0-9]', '', 'g')); v_tok text;
begin
  -- Solo para vehículos que ya pasaron por la caja
  if not exists (select 1 from caja_trabajos where patente = v_pat and not anulado) then return null; end if;
  insert into caja_tarjetas (patente) values (v_pat) on conflict (patente) do nothing;
  select token into v_tok from caja_tarjetas where patente = v_pat;
  return v_tok;
end $$;

create or replace function tarjeta_ver(p_token text) returns json language plpgsql stable security definer set search_path = public as $$
declare v_pat text; v_tel text; v_lav int; v_canjes int; v_nombre text; v_cumple json; v_amigos int; v_socio boolean;
begin
  select patente into v_pat from caja_tarjetas where token = p_token;
  if v_pat is null then return null; end if;
  v_tel := fid_telefono(v_pat);
  -- Mismas reglas que src/lib/fidelidad.js (contarSellos)
  select count(*) filter (where descuento_nombre is distinct from 'Sellos: lavado exterior gratis' and total > 0),
         count(*) filter (where descuento_nombre = 'Sellos: lavado exterior gratis')
    into v_lav, v_canjes
  from caja_trabajos t
  where t.patente = v_pat and not t.anulado and t.fecha >= date '2026-12-29'
    and exists (select 1 from jsonb_array_elements(t.items) i
      where btrim(coalesce(nullif(i->>'nombre_base', ''), i->>'nombre', '')) ~* '^(lavado (full|plus|por fuera|exterior)|membres)'
        and coalesce((i->>'es_membresia')::boolean, false) = false);
  select initcap(split_part(btrim(cliente), ' ', 1)) into v_nombre from caja_trabajos
    where patente = v_pat and not anulado and btrim(coalesce(cliente, '')) <> '' order by created_at desc limit 1;
  select json_build_object('dia', dia, 'mes', mes) into v_cumple from caja_cumpleanos where telefono = v_tel;
  select count(*) into v_amigos from caja_referidos r join caja_trabajos o on o.id = r.trabajo_id
    left join caja_trabajos c on c.id = r.canjeado_trabajo_id
    where (r.referidor_patente = v_pat or r.referidor_telefono = v_tel) and not o.anulado and (c.id is null or c.anulado);
  v_socio := exists (select 1 from socios_zafepay where patente = v_pat and estado in ('active', 'indebt'));
  return json_build_object('nombre', v_nombre, 'patente', v_pat, 'saldo', greatest(0, v_lav - v_canjes * 4),
    'cumple', v_cumple, 'puede_cumple', v_tel is not null, 'amigos', v_amigos, 'socio', v_socio);
end $$;

-- El cliente anota su cumpleaños una sola vez; para corregirlo, lo hace la caja
create or replace function tarjeta_cumple(p_token text, p_dia int, p_mes int) returns boolean language plpgsql security definer set search_path = public as $$
declare v_pat text; v_tel text;
begin
  select patente into v_pat from caja_tarjetas where token = p_token;
  if v_pat is null then return false; end if;
  v_tel := fid_telefono(v_pat);
  if v_tel is null or p_mes not between 1 and 12 or p_dia not between 1 and extract(day from (make_date(2024, p_mes, 1) + interval '1 month - 1 day'))::int then return false; end if;
  insert into caja_cumpleanos (telefono, nombre, dia, mes)
    values (v_tel, (select cliente from caja_trabajos where patente = v_pat and not anulado and cliente is not null order by created_at desc limit 1), p_dia, p_mes)
    on conflict (telefono) do nothing;
  return found;
end $$;

revoke execute on function fid_telefono(text) from public, anon, authenticated;
grant execute on function tarjeta_token(text), tarjeta_ver(text), tarjeta_cumple(text, int, int) to anon, authenticated;

-- tarjeta_ver también informa si el 50% de cumpleaños ya se usó este año
do $do$
declare d text := pg_get_functiondef('public.tarjeta_ver(text)'::regprocedure);
begin
  if d not like '%cumple_usado%' then
    d := replace(d, '''puede_cumple'', v_tel is not null,', '''puede_cumple'', v_tel is not null, ''cumple_usado'', exists (select 1 from caja_trabajos u where u.descuento_nombre = ''Cumpleaños: 50% en Lavado full'' and not u.anulado and u.fecha >= current_date - 300 and (u.patente = v_pat or fid_celular(u.telefono) = v_tel)),');
    execute d;
  end if;
end $do$;
