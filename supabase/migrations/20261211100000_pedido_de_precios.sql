-- T1 (precio de acciones, CEDEARs y ONs). Los precios de mercado se piden al
-- abrir la app, como mucho una vez cada 20 minutos (C148, C149). La base decide
-- quién puede pedir y cuándo, con la sesión de quien abrió la app: el proceso
-- que habla con la fuente no necesita validar tokens.

-- Una sola fila: cuándo fue el último pedido y qué día se mandó el último
-- aviso. Nadie la escribe directo: solo sus funciones. Los miembros la leen,
-- como todo en la copia del grupo.
create table public.pedido_de_precios (
  id boolean primary key default true,
  pedido_en timestamptz,
  avisado_el date,
  constraint pedido_de_precios_una_fila check (id)
);

select public.agregar_autoria('public.pedido_de_precios');

insert into public.pedido_de_precios default values;

alter table public.pedido_de_precios enable row level security;
revoke all on public.pedido_de_precios from public, anon, authenticated, carga_precios;
create policy solo_miembros_leen on public.pedido_de_precios for select to authenticated
  using ((select public.es_miembro()));
grant select on public.pedido_de_precios to authenticated;

-- Reserva el pedido de precios. Falla si quien llama no es del grupo (C158).
-- Devuelve true si el último pedido fue hace más de 20 minutos, y en ese mismo
-- update anota el nuevo: dos aperturas a la vez esperan el bloqueo de la fila,
-- y la segunda ya ve el pedido de la primera y da false (C149).
create function public.reservar_pedido_de_precios() returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.es_miembro() then
    raise exception using
      errcode = '42501',
      message = 'Solo alguien del grupo puede pedir precios';
  end if;

  update public.pedido_de_precios
  set pedido_en = now()
  where pedido_en is null or pedido_en < now() - interval '20 minutes';
  return found;
end;
$$;

revoke execute on function public.reservar_pedido_de_precios() from public, anon, authenticated;
grant execute on function public.reservar_pedido_de_precios() to authenticated;

-- Reserva el aviso por mail del día (C156): true la primera vez de cada día
-- argentino, false el resto. La usa solo el proceso de precios.
create function public.reservar_aviso_del_dia() returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  update public.pedido_de_precios
  set avisado_el = v_hoy
  where avisado_el is distinct from v_hoy;
  return found;
end;
$$;

revoke execute on function public.reservar_aviso_del_dia() from public, anon, authenticated;
grant execute on function public.reservar_aviso_del_dia() to carga_precios;

-- La lista a cotizar suma precio_cada, del tipo de instrumento: cada cuántas
-- unidades se cotiza (100 para la ON, C36 y C152). Así el proceso no repite la
-- regla. Cambian las columnas, así que se borra y se vuelve a crear.
drop function public.instrumentos_a_cotizar();

create function public.instrumentos_a_cotizar()
returns table (id uuid, tipo text, ticker text, moneda public.moneda, codigo_cafci text, clave text, ultima_fecha date, precio_cada integer)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, i.tipo, i.ticker, i.moneda, f.codigo_cafci,
         case when i.tipo = 'FCI' then f.codigo_cafci else i.ticker end,
         (select max(p.fecha) from public.precio p where p.instrumento_id = i.id),
         ti.precio_cada
  from public.instrumento i
  join public.tipo_instrumento ti on ti.codigo = i.tipo
  left join public.instrumento_fci f on f.instrumento_id = i.id
  order by i.ticker, i.moneda
$$;

revoke execute on function public.instrumentos_a_cotizar() from public, anon, authenticated;
grant execute on function public.instrumentos_a_cotizar() to carga_precios;
