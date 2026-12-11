-- T2 (precio de USA y cripto). Las funciones que guardan un instrumento reciben
-- el mercado (C161, C164), y la lista a cotizar lo trae, así el proceso de
-- precios sabe a qué fuente pedirle cada uno. Cambian los parámetros y las
-- columnas, así que se borran y se vuelven a crear.

drop function public.guardar_operacion_con_instrumento(
  uuid, text, date, numeric, numeric, text, text, text, public.moneda, numeric, date, text, numeric, text, text, numeric
);
drop function public.guardar_instrumento(text, text, text, public.moneda, uuid, date, text, numeric, text, text, numeric);

-- Sin mercado: al crear, el de su tipo (lo pone instrumento_mercado_por_defecto);
-- al editar, el que ya tenía.
create function public.guardar_instrumento(
  p_tipo text,
  p_ticker text,
  p_nombre text,
  p_moneda public.moneda,
  p_id uuid default null,
  p_vencimiento date default null,
  p_codigo_cafci text default null,
  p_ratio numeric default null,
  p_subyacente text default null,
  p_emisor text default null,
  p_valor_nominal_residual numeric default null,
  p_mercado text default null
) returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_id is null then
    insert into public.instrumento (tipo, ticker, nombre, moneda, vencimiento, mercado)
    values (p_tipo, p_ticker, p_nombre, p_moneda, p_vencimiento, p_mercado)
    returning id into v_id;
  else
    -- Primero sale el detalle que se quedó sin datos. Si el tipo cambió, el
    -- detalle viejo ya no corresponde y frenaría el cambio.
    delete from public.instrumento_fci where instrumento_id = p_id and p_codigo_cafci is null;
    delete from public.instrumento_cedear where instrumento_id = p_id and p_ratio is null and p_subyacente is null;
    delete from public.instrumento_on
    where instrumento_id = p_id and p_emisor is null and p_valor_nominal_residual is null;

    update public.instrumento
    set tipo = p_tipo, ticker = p_ticker, nombre = p_nombre, moneda = p_moneda, vencimiento = p_vencimiento,
        mercado = coalesce(p_mercado, mercado)
    where id = p_id
    returning id into v_id;

    if v_id is null then
      raise exception using errcode = 'LH004', message = 'No se encontró. Puede que alguien lo haya borrado';
    end if;
  end if;

  -- El detalle con datos se guarda. Si no es del tipo del instrumento, su
  -- clave foránea lo rechaza y no se guarda nada. Sin cambios, la autoría no
  -- se toca.
  if p_codigo_cafci is not null then
    insert into public.instrumento_fci as d (instrumento_id, codigo_cafci)
    values (v_id, p_codigo_cafci)
    on conflict (instrumento_id) do update set codigo_cafci = excluded.codigo_cafci
    where d.codigo_cafci is distinct from excluded.codigo_cafci;
  end if;

  if p_ratio is not null or p_subyacente is not null then
    insert into public.instrumento_cedear as d (instrumento_id, ratio, subyacente)
    values (v_id, p_ratio, p_subyacente)
    on conflict (instrumento_id) do update set ratio = excluded.ratio, subyacente = excluded.subyacente
    where (d.ratio, d.subyacente) is distinct from (excluded.ratio, excluded.subyacente);
  end if;

  if p_emisor is not null or p_valor_nominal_residual is not null then
    insert into public.instrumento_on as d (instrumento_id, emisor, valor_nominal_residual)
    values (v_id, p_emisor, p_valor_nominal_residual)
    on conflict (instrumento_id) do update
      set emisor = excluded.emisor, valor_nominal_residual = excluded.valor_nominal_residual
    where (d.emisor, d.valor_nominal_residual) is distinct from (excluded.emisor, excluded.valor_nominal_residual);
  end if;

  return v_id;
end;
$$;

grant execute on function public.guardar_instrumento(
  text, text, text, public.moneda, uuid, date, text, numeric, text, text, numeric, text
) to authenticated;

-- La compra de un instrumento nuevo, igual que antes, con su mercado.
create function public.guardar_operacion_con_instrumento(
  p_cuenta_id uuid,
  p_tipo_operacion text,
  p_fecha date,
  p_cantidad numeric,
  p_precio_unitario numeric,
  p_tipo text,
  p_ticker text,
  p_nombre text,
  p_moneda public.moneda,
  p_comision numeric default 0,
  p_vencimiento date default null,
  p_codigo_cafci text default null,
  p_ratio numeric default null,
  p_subyacente text default null,
  p_emisor text default null,
  p_valor_nominal_residual numeric default null,
  p_mercado text default null
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_instrumento uuid;
  v_operacion uuid;
begin
  v_instrumento := public.guardar_instrumento(
    p_tipo => p_tipo,
    p_ticker => p_ticker,
    p_nombre => p_nombre,
    p_moneda => p_moneda,
    p_vencimiento => p_vencimiento,
    p_codigo_cafci => p_codigo_cafci,
    p_ratio => p_ratio,
    p_subyacente => p_subyacente,
    p_emisor => p_emisor,
    p_valor_nominal_residual => p_valor_nominal_residual,
    p_mercado => p_mercado
  );

  insert into public.operacion (cuenta_id, instrumento_id, tipo, fecha, cantidad, precio_unitario, moneda, comision)
  values (p_cuenta_id, v_instrumento, p_tipo_operacion, p_fecha, p_cantidad, p_precio_unitario, p_moneda, p_comision)
  returning id into v_operacion;

  return v_operacion;
end;
$$;

grant execute on function public.guardar_operacion_con_instrumento(
  uuid, text, date, numeric, numeric, text, text, text, public.moneda, numeric, date, text, numeric, text, text, numeric, text
) to authenticated;

-- La lista a cotizar suma el mercado: el proceso decide con él a qué fuente
-- pedirle cada instrumento.
drop function public.instrumentos_a_cotizar();

create function public.instrumentos_a_cotizar()
returns table (
  id uuid, tipo text, ticker text, moneda public.moneda, codigo_cafci text, clave text, ultima_fecha date,
  precio_cada integer, mercado text
)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, i.tipo, i.ticker, i.moneda, f.codigo_cafci,
         case when i.tipo = 'FCI' then f.codigo_cafci else i.ticker end,
         (select max(p.fecha) from public.precio p where p.instrumento_id = i.id),
         ti.precio_cada,
         i.mercado
  from public.instrumento i
  join public.tipo_instrumento ti on ti.codigo = i.tipo
  left join public.instrumento_fci f on f.instrumento_id = i.id
  order by i.ticker, i.moneda
$$;

revoke execute on function public.instrumentos_a_cotizar() from public, anon, authenticated;
grant execute on function public.instrumentos_a_cotizar() to carga_precios;
