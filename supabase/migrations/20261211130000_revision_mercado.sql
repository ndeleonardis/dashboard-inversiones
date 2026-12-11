-- Revisión de código del cambio de precio de USA y cripto.

-- 1. El aviso de una fuente que no respondió (PPI o Alpaca) tiene su propio
-- tope por día, aparte del de un pedido que se cortó y del de instrumentos
-- sin precio (C156). Compartido con el de falla, un Alpaca caído a la mañana
-- tapaba una caída del flujo a la tarde.
alter table public.pedido_de_precios add column fuente_avisada_el date;

-- true la primera vez de cada día argentino, false el resto. La usa solo el
-- proceso de precios, en el aviso de una fuente que no respondió.
create function public.reservar_aviso_de_fuente_del_dia() returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  update public.pedido_de_precios
  set fuente_avisada_el = v_hoy
  where fuente_avisada_el is distinct from v_hoy;
  return found;
end;
$$;

revoke execute on function public.reservar_aviso_de_fuente_del_dia() from public, anon, authenticated;
grant execute on function public.reservar_aviso_de_fuente_del_dia() to carga_precios;

-- 2. Un precio pedido con el mercado viejo se saltea, como el pedido con el
-- ticker o la moneda viejos (C164, spec sección 7). Si el pedido manda el
-- mercado con que se pidió y ya no es el del instrumento, el precio es de la
-- otra fuente. Sin mercado (el flujo de los FCI), no se compara: un FCI tiene
-- un solo mercado.
create or replace function public.guardar_precios(p_precios jsonb)
returns table (guardados integer, salteados integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_futuro record;
begin
  select e ->> 'instrumento_id' as instrumento_id, e ->> 'fecha' as fecha into v_futuro
  from jsonb_array_elements(p_precios) as e
  where (e ->> 'fecha')::date > current_date
  limit 1;
  if found then
    raise exception using
      errcode = 'LH005',
      message = format('El precio del instrumento %s tiene fecha %s, posterior a hoy', v_futuro.instrumento_id, v_futuro.fecha);
  end if;

  return query
  with recibidos as (
    select (e ->> 'instrumento_id')::uuid as instrumento_id,
           (e ->> 'fecha')::date as fecha,
           (e ->> 'valor')::numeric as valor,
           (e ->> 'cada')::integer as cada,
           (e ->> 'moneda')::public.moneda as moneda,
           e ->> 'fuente' as fuente,
           e ->> 'clave' as clave,
           e ->> 'mercado' as mercado,
           orden
    from jsonb_array_elements(p_precios) with ordinality as x (e, orden)
  ),
  unicos as (
    select distinct on (r.instrumento_id, r.fecha) r.*
    from recibidos r
    order by r.instrumento_id, r.fecha, r.orden desc
  ),
  vigentes as (
    select u.instrumento_id, u.fecha, u.valor, u.cada, u.moneda, u.fuente
    from unicos u
    join public.instrumento i on i.id = u.instrumento_id and i.moneda = u.moneda
    left join public.instrumento_fci f on f.instrumento_id = i.id
    where u.clave = case when i.tipo = 'FCI' then f.codigo_cafci else i.ticker end
      and (u.mercado is null or u.mercado = i.mercado)
    for share of i
  ),
  cambiados as (
    insert into public.precio as p (instrumento_id, fecha, valor, cada, moneda, fuente)
    select v.instrumento_id, v.fecha, v.valor, v.cada, v.moneda, v.fuente from vigentes v
    on conflict (instrumento_id, fecha) do update
      set valor = excluded.valor, cada = excluded.cada, moneda = excluded.moneda,
          fuente = excluded.fuente, capturado_en = now()
      where (p.valor, p.cada, p.moneda, p.fuente)
        is distinct from (excluded.valor, excluded.cada, excluded.moneda, excluded.fuente)
    returning 1
  )
  select (select count(*) from cambiados)::integer,
         ((select count(*) from unicos) - (select count(*) from vigentes))::integer;
end;
$$;

revoke execute on function public.guardar_precios(jsonb) from public, anon, authenticated;
grant execute on function public.guardar_precios(jsonb) to carga_precios;

-- 3. El mercado por defecto se pone antes de decidir si se borran los
-- precios. Los triggers before de una tabla corren por orden alfabético: con
-- el nombre anterior corría después de instrumento_borrar_precios, que no veía
-- el mercado que cambiaba solo al cambiar el tipo (C164).
drop trigger instrumento_mercado_por_defecto on public.instrumento;
create trigger instrumento_a_mercado_por_defecto
  before insert or update of tipo, mercado on public.instrumento
  for each row execute function public.poner_mercado_por_defecto();
