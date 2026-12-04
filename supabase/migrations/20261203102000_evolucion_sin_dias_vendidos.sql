-- T12 (precio de los FCI, C122). La evolución de una posición no incluye los
-- días en que la cuenta no tenía cuotapartes (vendió todo y todavía no volvió
-- a comprar): sin tenencia no hay nada que dibujar, y una línea pegada a cero
-- parecería una tenencia que vale cero. Se reemplaza la función: mismos
-- argumentos y columnas, así sus permisos se conservan.
create or replace function public.evolucion_de_la_posicion(p_cuenta uuid, p_instrumento uuid)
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
    and e.cantidad > 0
  order by d.fecha
$$;
