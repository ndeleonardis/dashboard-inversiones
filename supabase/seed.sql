-- Datos ficticios para el proyecto de desarrollo (T13). Nunca se cargan en la
-- copia real. Las fechas son relativas al día en que se cargan, así el mes
-- actual siempre tiene movimientos para probar el resumen.

insert into public.persona (nombre, email) values
  ('Ana Ejemplo', 'ana@example.com'),
  ('Beto Ejemplo', 'beto@example.com'),
  ('Caro Ejemplo', null);

insert into public.cuenta (persona_id, tipo_cuenta_id, entidad, nombre)
select p.id, t.id, c.entidad, c.nombre
from (values
  ('Ana Ejemplo', 'Banco', 'Banco Ejemplo', 'Caja de ahorro'),
  ('Ana Ejemplo', 'Comitente nacional', 'Broker Ejemplo', null),
  ('Beto Ejemplo', 'Comitente del exterior', 'Broker del Exterior Ejemplo', null),
  ('Beto Ejemplo', 'Billetera', 'Billetera Ejemplo', null)
) as c (persona, tipo, entidad, nombre)
join public.persona p on p.nombre = c.persona
join public.tipo_cuenta t on t.nombre = c.tipo;

insert into public.instrumento (tipo, ticker, nombre, moneda, vencimiento) values
  ('CEDEAR', 'EJM', 'Empresa Ejemplo', 'ARS', null),
  ('CEDEAR', 'EJMD', 'Empresa Ejemplo', 'USD', null),
  ('ACCION', 'DEMO', 'Demo S.A.', 'ARS', null),
  ('ETF', 'ETFEJ', 'ETF Ejemplo', 'USD', null),
  ('ON', 'ONEJD', 'ON Ejemplo 2028', 'USD', current_date + 900),
  ('FCI', 'FCIEJ', 'FCI Ejemplo Ahorro', 'ARS', null),
  ('CRIPTO', 'CRIPEJ', 'Cripto Ejemplo', 'USD', null);

insert into public.instrumento_fci (instrumento_id, codigo_cafci)
select id, '0000' from public.instrumento where ticker = 'FCIEJ';

-- "dias" cuenta desde el primer día del mes actual. Las compras van antes que
-- las ventas, así ninguna venta queda sin respaldo.
insert into public.operacion (cuenta_id, instrumento_id, tipo, fecha, cantidad, precio_unitario, moneda, comision)
select c.id, i.id, o.tipo, (date_trunc('month', current_date) + o.dias * interval '1 day')::date,
       o.cantidad, o.precio, i.moneda, o.comision
from (values
  ('Broker Ejemplo', 'EJM', 'ARS', 'COMPRA', -80, 10, 15000, 120),
  ('Broker Ejemplo', 'EJM', 'ARS', 'COMPRA', -50, 10, 18000, 150),
  ('Broker Ejemplo', 'EJM', 'ARS', 'VENTA', -20, 5, 21000, 90),
  ('Broker Ejemplo', 'DEMO', 'ARS', 'COMPRA', -40, 100, 1200, 0),
  ('Broker Ejemplo', 'FCIEJ', 'ARS', 'COMPRA', -30, 5000, 12.5, 0),
  -- El mismo fondo en otra cuenta, para ver en Inversiones una fila sumada con dos cuentas.
  ('Banco Ejemplo', 'FCIEJ', 'ARS', 'COMPRA', -15, 2000, 13, 0),
  ('Broker Ejemplo', 'EJMD', 'USD', 'COMPRA', -60, 20, 15, 1),
  ('Broker del Exterior Ejemplo', 'ETFEJ', 'USD', 'COMPRA', -70, 3, 520, 0),
  ('Broker del Exterior Ejemplo', 'ONEJD', 'USD', 'COMPRA', -45, 1000, 98.5, 2),
  ('Billetera Ejemplo', 'CRIPEJ', 'USD', 'COMPRA', -25, 0.05, 60000, 0)
) as o (entidad, ticker, moneda, tipo, dias, cantidad, precio, comision)
join public.cuenta c on c.entidad = o.entidad
join public.instrumento i on i.ticker = o.ticker and i.moneda = o.moneda::public.moneda;

-- Precios de ejemplo, con fechas relativas a hoy. Hay uno que gana, uno que
-- pierde, un FCI publicado cada mil cuotapartes, una ON cada 100 de valor
-- nominal, uno viejo (desactualizado) y dos sin precio (DEMO y CRIPEJ).
insert into public.precio (instrumento_id, fecha, valor, cada, moneda, fuente)
select i.id, current_date - p.dias, p.valor, p.cada, i.moneda, 'Ejemplo'
from (values
  ('EJM', 'ARS', 1, 23000, 1),
  ('EJMD', 'USD', 1, 14, 1),
  ('ONEJD', 'USD', 1, 101.25, 100),
  ('ETFEJ', 'USD', 20, 510, 1)
) as p (ticker, moneda, dias, valor, cada)
join public.instrumento i on i.ticker = p.ticker and i.moneda = p.moneda::public.moneda;

-- El FCI de ejemplo con tres semanas de valores, para ver su gráfico y su rinde.
-- Solo días hábiles: los fines de semana la CAFCI no publica, y el gráfico los
-- deja sin dibujar. El último día hábil vale siempre 13.250,75 y hacia atrás
-- cada día hábil vale 4,50 menos.
insert into public.precio (instrumento_id, fecha, valor, cada, moneda, fuente)
select i.id, h.fecha, round(13250.75 - (h.n - 1) * 4.5, 2), 1000, i.moneda, 'Ejemplo'
from public.instrumento i,
     (select d::date as fecha, row_number() over (order by d desc) as n
      from generate_series(current_date - 21, current_date - 1, interval '1 day') as d
      where extract(isodow from d) < 6) as h
where i.ticker = 'FCIEJ';

insert into public.gasto (tipo_gasto_id, persona_id, fecha, monto, moneda, descripcion)
select t.id, p.id, (date_trunc('month', current_date) + g.dia * interval '1 day')::date,
       g.monto, g.moneda::public.moneda, g.descripcion
from (values
  ('Súper', null, 0, 85000.50, 'ARS', 'Compra del mes'),
  ('Luz', null, 1, 32000, 'ARS', null),
  ('Nafta', 'Ana Ejemplo', 2, 45000, 'ARS', null),
  ('Otros', 'Beto Ejemplo', 1, 120, 'USD', 'Suscripción'),
  ('Colegio', null, -20, 250000, 'ARS', null),
  ('Otros', null, -15, 80, 'USD', null)
) as g (categoria, persona, dia, monto, moneda, descripcion)
join public.tipo_gasto t on t.nombre = g.categoria
left join public.persona p on p.nombre = g.persona;

insert into public.ingreso (tipo_ingreso_id, persona_id, cuenta_id, fecha, monto, moneda)
select t.id, p.id, c.id, (date_trunc('month', current_date) + i.dia * interval '1 day')::date,
       i.monto, i.moneda::public.moneda
from (values
  ('Sueldo', 'Ana Ejemplo', 'Banco Ejemplo', 0, 1500000, 'ARS'),
  ('Sueldo', 'Beto Ejemplo', null, 0, 3000, 'USD'),
  ('Otros', 'Beto Ejemplo', null, 3, 200000, 'ARS'),
  ('Sueldo', 'Ana Ejemplo', 'Banco Ejemplo', -30, 1450000, 'ARS')
) as i (categoria, persona, entidad, dia, monto, moneda)
join public.tipo_ingreso t on t.nombre = i.categoria
join public.persona p on p.nombre = i.persona
left join public.cuenta c on c.entidad = i.entidad;

-- Pesaje, con nombres ficticios (C60): uno con cada objetivo y uno
-- desactivado. Seis semanas, y en una de ellas falta alguien.
insert into public.pesaje_integrante (nombre, objetivo, activo) values
  ('Ana Ejemplo', 'bajar', true),
  ('Caro Ejemplo', 'subir', true),
  ('Mascota de ejemplo', 'ninguno', true),
  ('Mascota anterior de ejemplo', 'bajar', false);

insert into public.pesaje (pesaje_integrante_id, fecha, peso, observaciones)
select i.id, current_date - p.semanas * 7, p.peso, p.observaciones
from (values
  ('Ana Ejemplo', 5, 62.40, null),
  ('Ana Ejemplo', 4, 62.10, null),
  ('Ana Ejemplo', 3, 62.30, 'Después de un cumpleaños'),
  ('Ana Ejemplo', 2, 61.90, null),
  ('Ana Ejemplo', 1, 61.75, null),
  ('Ana Ejemplo', 0, 61.80, null),
  ('Caro Ejemplo', 5, 30.10, null),
  ('Caro Ejemplo', 4, 30.25, null),
  ('Caro Ejemplo', 3, 30.20, null),
  ('Caro Ejemplo', 1, 30.60, null),
  ('Caro Ejemplo', 0, 30.75, null),
  ('Mascota de ejemplo', 5, 4.35, null),
  ('Mascota de ejemplo', 4, 4.40, 'Comió antes de pesarse'),
  ('Mascota de ejemplo', 3, 4.35, null),
  ('Mascota de ejemplo', 2, 4.30, null),
  ('Mascota de ejemplo', 1, 4.30, null),
  ('Mascota de ejemplo', 0, 4.25, null),
  ('Mascota anterior de ejemplo', 8, 6.10, null),
  ('Mascota anterior de ejemplo', 7, 6.00, null)
) as p (nombre, semanas, peso, observaciones)
join public.pesaje_integrante i on i.nombre = p.nombre;
