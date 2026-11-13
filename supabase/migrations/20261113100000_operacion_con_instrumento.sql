-- Cambio instrumento-en-la-operacion, T1. La compra de un instrumento que
-- todavía no está cargado: el instrumento y su operación se guardan juntos, o
-- no se guarda ninguno (C83). Así no queda un instrumento suelto que al
-- reintentar choque con su propio ticker.
--
-- El instrumento lo guarda guardar_instrumento, con sus datos propios y sus
-- reglas. La moneda llega una sola vez y vale para los dos (regla 2). security
-- invoker: pasa por el RLS y la autoría igual que un insert de la app.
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
  p_valor_nominal_residual numeric default null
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
    p_valor_nominal_residual => p_valor_nominal_residual
  );

  insert into public.operacion (cuenta_id, instrumento_id, tipo, fecha, cantidad, precio_unitario, moneda, comision)
  values (p_cuenta_id, v_instrumento, p_tipo_operacion, p_fecha, p_cantidad, p_precio_unitario, p_moneda, p_comision)
  returning id into v_operacion;

  return v_operacion;
end;
$$;

grant execute on function public.guardar_operacion_con_instrumento(
  uuid, text, date, numeric, numeric, text, text, text, public.moneda, numeric, date, text, numeric, text, text, numeric
) to authenticated;
