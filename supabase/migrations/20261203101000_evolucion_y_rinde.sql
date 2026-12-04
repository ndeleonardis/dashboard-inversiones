-- T6 (precio de los FCI). Lo que necesita el gráfico de una posición y el
-- rinde de un fondo. Las dos son security invoker: leen con los permisos de
-- quien pregunta, así que el RLS de operacion, cuenta y precio sigue valiendo.

-- Un punto por cada día con valor publicado, desde la primera compra de esa
-- cuenta. En cada uno, el valor de la tenencia (las cuotapartes que había ese
-- día por el valor de ese día) y lo invertido a costo promedio (C12) con las
-- operaciones hasta ese día. Un día sin valor no tiene fila: ni se rellena ni
-- vale cero (regla 5), y el gráfico une el día anterior con el siguiente. Una
-- compra o una venta mueve las dos columnas el mismo día (C115). Va en la
-- moneda del instrumento, que es la de la cuenta y la del precio.
create function public.evolucion_de_la_posicion(p_cuenta uuid, p_instrumento uuid)
returns table (fecha date, valor numeric, invertido numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select d.fecha,
         e.cantidad * d.valor / d.cada,
         e.costo
  from public.precio d
  cross join lateral (
    select (x.estado).cantidad as cantidad, (x.estado).costo as costo
    from (
      select public.costo_promedio(o.tipo, o.cantidad, o.precio_unitario, o.comision, ti.precio_cada order by o.fecha, o.orden)
        as estado
      from public.operacion o
      join public.instrumento i on i.id = o.instrumento_id
      join public.tipo_instrumento ti on ti.codigo = i.tipo
      where o.cuenta_id = p_cuenta and o.instrumento_id = p_instrumento and o.fecha <= d.fecha
    ) x
  ) e
  where d.instrumento_id = p_instrumento
    and d.fecha >= (
      select min(o.fecha) from public.operacion o
      where o.cuenta_id = p_cuenta and o.instrumento_id = p_instrumento
    )
    and e.cantidad is not null
  order by d.fecha
$$;

-- Cuánto cambió el valor de la cuotaparte, como fracción (0,021 es 2,1 %),
-- sin importar las compras ni las ventas (C118). Mide el último valor contra
-- el primero y contra el de hace 30 días de esa última fecha. Si no hay valor
-- justo ese día, contra el último anterior (C119), y si no hay ninguno, el de
-- 30 días queda null. Con un solo valor no hay con qué comparar: null y nunca
-- 0. Sin ningún valor no devuelve filas. Cada fila lleva desde qué fecha se
-- midió.
create function public.rinde_del_fondo(p_instrumento uuid)
returns table (rinde_30_dias numeric, desde_30_dias date, rinde_total numeric, desde_total date)
language sql
stable
security invoker
set search_path = ''
as $$
  with ultimo as (
    select p.fecha, p.valor / p.cada as v
    from public.precio p where p.instrumento_id = p_instrumento
    order by p.fecha desc limit 1
  ),
  primero as (
    select p.fecha, p.valor / p.cada as v
    from public.precio p where p.instrumento_id = p_instrumento
    order by p.fecha limit 1
  ),
  hace_30 as (
    select p.fecha, p.valor / p.cada as v
    from public.precio p, ultimo u
    where p.instrumento_id = p_instrumento and p.fecha <= u.fecha - 30
    order by p.fecha desc limit 1
  )
  select (u.v / h.v - 1)                                    as rinde_30_dias,
         h.fecha                                            as desde_30_dias,
         case when pr.fecha < u.fecha then u.v / pr.v - 1 end as rinde_total,
         case when pr.fecha < u.fecha then pr.fecha end       as desde_total
  from ultimo u
  cross join primero pr
  left join hace_30 h on true
$$;

revoke execute on function public.evolucion_de_la_posicion(uuid, uuid) from public, anon, authenticated;
grant execute on function public.evolucion_de_la_posicion(uuid, uuid) to authenticated;
revoke execute on function public.rinde_del_fondo(uuid) from public, anon, authenticated;
grant execute on function public.rinde_del_fondo(uuid) to authenticated;
