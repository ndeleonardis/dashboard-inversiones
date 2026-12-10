-- T1 (menú e Inversiones). Lo invertido por instrumento, sumado entre las
-- cuentas que dejan los filtros, y sus totales por moneda. Las dos son security
-- invoker: leen la vista posicion con los permisos de quien pregunta, así que
-- el RLS sigue valiendo.

-- Una fila por instrumento con cantidad (C127). El costo es la suma de los
-- costos de cada cuenta, cada uno con precio promedio (C12, C135). Los precios
-- van en la unidad que se muestra (C140): el promedio es el costo por unidad
-- por precio_cada del tipo, y el actual es el último valor publicado pasado a
-- esa misma unidad. Así el FCI da el valor de una cuotaparte (C35) y la ON el
-- precio cada 100 de valor nominal (C36). Sin precio, el precio actual, el
-- valor y el rendimiento son null y nunca 0 (C37, regla 5). Un instrumento
-- tiene una sola moneda, así que la fila nunca mezcla monedas (regla 2). Con
-- cuenta, vale la cuenta; si no, con persona, sus cuentas (C130).
create function public.inversiones(p_persona uuid default null, p_cuenta uuid default null)
returns table (
  instrumento_id uuid,
  tipo text,
  moneda public.moneda,
  cantidad numeric,
  costo numeric,
  precio_promedio numeric,
  precio_actual numeric,
  fecha_valor date,
  valor numeric,
  rendimiento numeric,
  rendimiento_pct numeric,
  sin_codigo_cafci boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.instrumento_id,
         i.tipo,
         p.moneda,
         sum(p.cantidad),
         sum(p.costo),
         sum(p.costo) / sum(p.cantidad) * ti.precio_cada,
         u.valor / u.cada * ti.precio_cada,
         u.fecha,
         sum(p.valor),
         sum(p.valor) - sum(p.costo),
         (sum(p.valor) - sum(p.costo)) / nullif(sum(p.costo), 0),
         bool_or(p.sin_codigo_cafci)
  from public.posicion p
  join public.instrumento i on i.id = p.instrumento_id
  join public.tipo_instrumento ti on ti.codigo = i.tipo
  left join lateral (
    select pr.fecha, pr.valor, pr.cada
    from public.precio pr
    where pr.instrumento_id = p.instrumento_id
    order by pr.fecha desc
    limit 1
  ) u on true
  where case
    when p_cuenta is not null then p.cuenta_id = p_cuenta
    when p_persona is not null then p.persona_id = p_persona
    else true
  end
  group by p.instrumento_id, i.tipo, p.moneda, ti.precio_cada, u.fecha, u.valor, u.cada
$$;

-- Una fila por moneda con algo invertido, con los mismos filtros (C131).
-- Como en invertido_grupo: el valor suma lo que tiene precio, y es null si no
-- hay ninguno; instrumentos_sin_precio cuenta cada instrumento una vez, porque
-- inversiones() ya los junta; si falta algún precio no hay rendimiento, porque
-- compararía el costo de todo contra el valor de una parte (C41, C42, C132).
create function public.totales_de_inversiones(p_persona uuid default null, p_cuenta uuid default null)
returns table (
  moneda public.moneda,
  costo numeric,
  valor numeric,
  instrumentos_sin_precio bigint,
  rendimiento numeric,
  rendimiento_pct numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select x.moneda,
         sum(x.costo),
         sum(x.valor),
         count(*) filter (where x.valor is null),
         case when count(x.valor) = count(*) then sum(x.valor) - sum(x.costo) end,
         case when count(x.valor) = count(*) then (sum(x.valor) - sum(x.costo)) / nullif(sum(x.costo), 0) end
  from public.inversiones(p_persona, p_cuenta) x
  group by x.moneda
$$;

revoke execute on function public.inversiones(uuid, uuid) from public, anon, authenticated;
grant execute on function public.inversiones(uuid, uuid) to authenticated;
revoke execute on function public.totales_de_inversiones(uuid, uuid) from public, anon, authenticated;
grant execute on function public.totales_de_inversiones(uuid, uuid) to authenticated;
