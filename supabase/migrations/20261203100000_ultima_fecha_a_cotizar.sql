-- T1 (precio de los FCI). La lista de instrumentos a cotizar suma la fecha del
-- último valor guardado, o null si no tiene ninguno. Con eso el proceso sabe a
-- cuáles les falta el histórico (C110) sin leer la tabla precio. Es una fecha:
-- la base de mercado sigue sin enterarse de cuánto tiene nadie. Cambian las
-- columnas que devuelve, así que se borra y se vuelve a crear.
drop function public.instrumentos_a_cotizar();

create function public.instrumentos_a_cotizar()
returns table (id uuid, tipo text, ticker text, moneda public.moneda, codigo_cafci text, clave text, ultima_fecha date)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, i.tipo, i.ticker, i.moneda, f.codigo_cafci,
         case when i.tipo = 'FCI' then f.codigo_cafci else i.ticker end,
         (select max(p.fecha) from public.precio p where p.instrumento_id = i.id)
  from public.instrumento i
  left join public.instrumento_fci f on f.instrumento_id = i.id
  order by i.ticker, i.moneda
$$;

revoke execute on function public.instrumentos_a_cotizar() from public, anon, authenticated;
grant execute on function public.instrumentos_a_cotizar() to carga_precios;
