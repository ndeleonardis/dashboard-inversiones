-- Resumen de tarjeta T6. La tarjeta de crédito, sus resúmenes leídos del PDF
-- y el gasto que deja cada uno. La base no sabe de bancos: recibe un resumen
-- neutro (fechas, líneas y totales) y vuelve a comprobar que cuadra (C177).

-- La tarjeta tiene dueño, como una cuenta (C181). No es una cuenta: no tiene
-- operaciones ni aparece en Inversiones (regla 4).
create table public.tarjeta (
  id uuid primary key default gen_random_uuid(),
  persona_id uuid not null,
  nombre text not null,
  constraint tarjeta_persona_fk foreign key (persona_id) references public.persona (id) on delete no action,
  constraint tarjeta_nombre_no_vacio check (length(trim(nombre)) > 0)
);

create unique index tarjeta_nombre_unico on public.tarjeta (persona_id, lower(trim(nombre)));

-- Un resumen por tarjeta y fecha de cierre (C179). El formato es el lector
-- que lo leyó; el PDF no se guarda, ni los datos del titular (C180).
create table public.resumen_tarjeta (
  id uuid primary key default gen_random_uuid(),
  tarjeta_id uuid not null,
  formato text not null,
  fecha_cierre date not null,
  fecha_vencimiento date not null,
  constraint resumen_tarjeta_tarjeta_fk foreign key (tarjeta_id) references public.tarjeta (id) on delete no action,
  constraint resumen_tarjeta_formato_no_vacio check (length(trim(formato)) > 0),
  constraint resumen_tarjeta_vencimiento_despues_del_cierre check (fecha_vencimiento >= fecha_cierre),
  constraint resumen_tarjeta_cierre_unico unique (tarjeta_id, fecha_cierre)
);

-- El total a pagar de cada moneda, como lo dice el resumen. Puede ser cero o
-- a favor.
create table public.resumen_tarjeta_total (
  id uuid primary key default gen_random_uuid(),
  resumen_tarjeta_id uuid not null,
  moneda public.moneda not null,
  total numeric not null,
  constraint resumen_tarjeta_total_resumen_fk foreign key (resumen_tarjeta_id)
    references public.resumen_tarjeta (id) on delete cascade,
  constraint resumen_tarjeta_total_decimales check (scale(total) <= 2),
  constraint resumen_tarjeta_total_moneda_unica unique (resumen_tarjeta_id, moneda)
);

-- Cada línea del resumen, en el orden del PDF. El monto lleva signo: pagos,
-- devoluciones y ajustes a favor van en negativo (C183).
create table public.resumen_tarjeta_linea (
  id uuid primary key default gen_random_uuid(),
  resumen_tarjeta_id uuid not null,
  orden integer not null,
  seccion text not null,
  fecha date,
  descripcion text not null,
  -- La tarjeta del consumo cuando el resumen trae más de una (C185).
  tarjeta text,
  cuota_numero integer,
  cuota_de integer,
  monto numeric not null,
  moneda public.moneda not null,
  constraint resumen_tarjeta_linea_resumen_fk foreign key (resumen_tarjeta_id)
    references public.resumen_tarjeta (id) on delete cascade,
  constraint resumen_tarjeta_linea_seccion_valida
    check (seccion in ('saldo_anterior', 'pagos', 'consumos', 'impuestos', 'ajustes')),
  constraint resumen_tarjeta_linea_descripcion_no_vacia check (length(trim(descripcion)) > 0),
  constraint resumen_tarjeta_linea_cuota_valida check (
    (cuota_numero is null and cuota_de is null)
    or (cuota_numero between 1 and cuota_de)
  ),
  constraint resumen_tarjeta_linea_decimales check (scale(monto) <= 2),
  constraint resumen_tarjeta_linea_orden_unico unique (resumen_tarjeta_id, orden)
);

-- El gasto que deja un resumen: uno por moneda, y se va con el resumen (C188).
alter table public.gasto
  add column resumen_tarjeta_id uuid,
  add constraint gasto_resumen_tarjeta_fk foreign key (resumen_tarjeta_id)
    references public.resumen_tarjeta (id) on delete cascade,
  add constraint gasto_resumen_tarjeta_moneda_unica unique (resumen_tarjeta_id, moneda);

select public.agregar_autoria(tabla)
from unnest(array[
  'public.tarjeta',
  'public.resumen_tarjeta',
  'public.resumen_tarjeta_total',
  'public.resumen_tarjeta_linea'
]::regclass[]) as tabla;

-- Las tarjetas se cargan y se editan desde la app. Los resúmenes entran solo
-- por guardar_resumen_tarjeta, así nadie suma una línea que descuadre el
-- total; desde la app se leen y se borran enteros.
grant select, insert, update, delete on public.tarjeta to authenticated;
grant select, delete on public.resumen_tarjeta to authenticated;
grant select on public.resumen_tarjeta_total, public.resumen_tarjeta_linea to authenticated;

do $$
declare
  v_tabla text;
begin
  foreach v_tabla in array array['tarjeta', 'resumen_tarjeta', 'resumen_tarjeta_total', 'resumen_tarjeta_linea'] loop
    execute format('alter table public.%I enable row level security', v_tabla);
    execute format(
      'create policy solo_miembros on public.%I for all to authenticated
         using ((select public.es_miembro())) with check ((select public.es_miembro()))',
      v_tabla
    );
  end loop;
end;
$$;

-- El gasto de un resumen dice lo que dice el resumen (C189): el monto, la
-- moneda y la fecha no cambian, y no se borra suelto. La categoría, la persona
-- y la descripción sí se editan. Solo guardar_resumen_tarjeta lo crea: marca
-- el resumen que está guardando, y el trigger lo reconoce.
create function public.proteger_gasto_de_resumen() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.resumen_tarjeta_id is not null
       and current_setting('lemonhouse.resumen_en_curso', true) is distinct from new.resumen_tarjeta_id::text then
      raise exception using
        errcode = 'LH010',
        message = 'Este gasto sale de un resumen de tarjeta: se carga subiendo el resumen';
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.resumen_tarjeta_id is distinct from old.resumen_tarjeta_id
       or (old.resumen_tarjeta_id is not null
           and (new.monto, new.moneda, new.fecha) is distinct from (old.monto, old.moneda, old.fecha)) then
      raise exception using
        errcode = 'LH010',
        message = 'El monto, la moneda y la fecha salen del resumen de la tarjeta. Para corregirlos, borrá el resumen y subilo de nuevo';
    end if;
    return new;
  end if;

  -- Al borrar el resumen, sus gastos se van en cascada: el resumen ya no está.
  if old.resumen_tarjeta_id is not null
     and exists (select 1 from public.resumen_tarjeta where id = old.resumen_tarjeta_id) then
    raise exception using
      errcode = 'LH010',
      message = 'Este gasto sale de un resumen de tarjeta. Para sacarlo, borrá el resumen entero';
  end if;
  return old;
end;
$$;

create trigger gasto_proteger_de_resumen
  before insert or update or delete on public.gasto
  for each row execute function public.proteger_gasto_de_resumen();

-- Guarda un resumen leído del PDF, entero o nada. Recibe:
--   { formato, cierre, vencimiento,
--     totales: { "ARS": "105000.00", "USD": "12.00" },
--     lineas: [ { seccion, fecha, descripcion, tarjeta, cuota_numero, cuota_de, monto, moneda } ] }
-- Los montos llegan como texto para no perder centavos. Vuelve a comprobar que
-- las líneas de cada moneda suman su total (LH008), rechaza el mismo cierre de
-- la misma tarjeta (LH009, con el resumen que ya está en detail) y crea un
-- gasto por moneda con total mayor que cero, con la fecha de vencimiento y sin
-- persona (C176, C181, C187).
--
-- security definer porque las líneas y los totales no se escriben desde la
-- app; por eso pregunta antes si quien llama es del grupo. La autoría toma el
-- email de la sesión igual.
create function public.guardar_resumen_tarjeta(p_tarjeta_id uuid, p_tipo_gasto_id uuid, p_resumen jsonb) returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_tarjeta text;
  v_resumen uuid;
  v_descuadre record;
begin
  if not public.es_miembro() then
    raise exception using errcode = '42501', message = 'Solo alguien del grupo puede cargar un resumen';
  end if;

  select nombre into v_tarjeta from public.tarjeta where id = p_tarjeta_id;
  if not found then
    raise exception using errcode = 'LH004', message = 'No se encontró. Puede que alguien lo haya borrado';
  end if;

  if p_resumen is null or jsonb_typeof(p_resumen -> 'lineas') <> 'array'
     or jsonb_typeof(p_resumen -> 'totales') <> 'object' then
    raise exception using errcode = '22P02', message = 'El resumen no tiene líneas ni totales';
  end if;

  select id into v_resumen
  from public.resumen_tarjeta
  where tarjeta_id = p_tarjeta_id and fecha_cierre = (p_resumen ->> 'cierre')::date;
  if found then
    raise exception using
      errcode = 'LH009',
      message = 'Este resumen ya está cargado',
      detail = v_resumen::text;
  end if;

  with lineas as (
    select (l ->> 'moneda')::public.moneda as moneda, (l ->> 'monto')::numeric as monto
    from jsonb_array_elements(p_resumen -> 'lineas') as l
  ),
  totales as (
    select t.key::public.moneda as moneda, t.value::numeric as total
    from jsonb_each_text(p_resumen -> 'totales') as t
  ),
  monedas as (
    select moneda from lineas union select moneda from totales
  )
  select m.moneda,
         coalesce((select sum(l.monto) from lineas l where l.moneda = m.moneda), 0) as suma,
         coalesce((select t.total from totales t where t.moneda = m.moneda), 0) as total
  into v_descuadre
  from monedas m
  where coalesce((select sum(l.monto) from lineas l where l.moneda = m.moneda), 0)
     <> coalesce((select t.total from totales t where t.moneda = m.moneda), 0)
  order by m.moneda
  limit 1;
  if found then
    raise exception using
      errcode = 'LH008',
      message = format(
        'No se guardó: en %s las líneas suman %s y el resumen dice %s',
        v_descuadre.moneda, v_descuadre.suma, v_descuadre.total
      );
  end if;

  insert into public.resumen_tarjeta (tarjeta_id, formato, fecha_cierre, fecha_vencimiento)
  values (
    p_tarjeta_id,
    p_resumen ->> 'formato',
    (p_resumen ->> 'cierre')::date,
    (p_resumen ->> 'vencimiento')::date
  )
  returning id into v_resumen;

  insert into public.resumen_tarjeta_total (resumen_tarjeta_id, moneda, total)
  select v_resumen, t.key::public.moneda, t.value::numeric
  from jsonb_each_text(p_resumen -> 'totales') as t;

  insert into public.resumen_tarjeta_linea (
    resumen_tarjeta_id, orden, seccion, fecha, descripcion, tarjeta, cuota_numero, cuota_de, monto, moneda
  )
  select v_resumen, l.orden::integer, l.valor ->> 'seccion', (l.valor ->> 'fecha')::date,
         l.valor ->> 'descripcion', nullif(trim(l.valor ->> 'tarjeta'), ''),
         (l.valor ->> 'cuota_numero')::integer, (l.valor ->> 'cuota_de')::integer,
         (l.valor ->> 'monto')::numeric, (l.valor ->> 'moneda')::public.moneda
  from jsonb_array_elements(p_resumen -> 'lineas') with ordinality as l(valor, orden);

  perform set_config('lemonhouse.resumen_en_curso', v_resumen::text, true);
  insert into public.gasto (tipo_gasto_id, persona_id, fecha, monto, moneda, descripcion, resumen_tarjeta_id)
  select p_tipo_gasto_id, null, (p_resumen ->> 'vencimiento')::date, t.total, t.moneda,
         'Resumen de ' || v_tarjeta, v_resumen
  from public.resumen_tarjeta_total t
  where t.resumen_tarjeta_id = v_resumen and t.total > 0;
  perform set_config('lemonhouse.resumen_en_curso', '', true);

  return v_resumen;
end;
$$;

revoke execute on function public.guardar_resumen_tarjeta(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.guardar_resumen_tarjeta(uuid, uuid, jsonb) to authenticated;
