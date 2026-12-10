-- T2 (menú e Inversiones). Cada operación de la tenencia actual de cada cuenta
-- e instrumento, para el detalle de Inversiones.
--
-- La tenencia actual empieza después de la última vez que la cuenta quedó en
-- cero (C143): se acumula la cantidad en el orden de la posición (fecha y orden
-- de carga), y pasan solo las operaciones que no tienen ningún cero desde ellas
-- hasta el final. Una cuenta que vendió todo no tiene ninguna.
--
-- Una compra trae lo invertido con la misma cuenta que paso_costo_promedio
-- (cantidad × precio ÷ precio_cada + comisión, C12), su valor con el último
-- precio y su rendimiento (C141). Una venta los trae en null: no tiene valor
-- propio, y la fila de Inversiones usa el precio promedio (C142). Sin precio,
-- el valor y el rendimiento son null y nunca 0 (C37, regla 5).
-- security_invoker: el RLS de operacion, cuenta y precio sigue valiendo.
create view public.operacion_vigente
with (security_invoker = true)
as
with acumuladas as (
  select o.*,
         ti.precio_cada,
         sum(case o.tipo when 'COMPRA' then o.cantidad when 'VENTA' then -o.cantidad else 0 end)
           over (partition by o.cuenta_id, o.instrumento_id order by o.fecha, o.orden) as acumulado
  from public.operacion o
  join public.instrumento i on i.id = o.instrumento_id
  join public.tipo_instrumento ti on ti.codigo = i.tipo
),
marcadas as (
  select a.*,
         count(*) filter (where a.acumulado = 0)
           over (partition by a.cuenta_id, a.instrumento_id order by a.fecha, a.orden
                 rows between current row and unbounded following) as ceros_desde_aca
  from acumuladas a
),
vigentes as (
  select m.*,
         case when m.tipo = 'COMPRA' then m.cantidad * m.precio_unitario / m.precio_cada + m.comision end as invertido,
         case when m.tipo = 'COMPRA' then m.cantidad * u.valor / u.cada end as valor
  from marcadas m
  left join lateral (
    select pr.valor, pr.cada
    from public.precio pr
    where pr.instrumento_id = m.instrumento_id
    order by pr.fecha desc
    limit 1
  ) u on true
  where m.ceros_desde_aca = 0
)
select v.id,
       v.cuenta_id,
       c.persona_id,
       v.instrumento_id,
       v.tipo,
       v.fecha,
       v.orden,
       v.cantidad,
       v.precio_unitario,
       v.comision,
       v.moneda,
       v.invertido,
       v.valor,
       v.valor - v.invertido as rendimiento,
       (v.valor - v.invertido) / nullif(v.invertido, 0) as rendimiento_pct
from vigentes v
join public.cuenta c on c.id = v.cuenta_id;

grant select on public.operacion_vigente to authenticated;
