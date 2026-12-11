-- Revisión de código del cambio de precio de acciones. El aviso de un pedido
-- que falla tiene su propio tope por día, aparte del de instrumentos sin
-- precio (C156). Con un solo tope, un mail de la mañana por una especie sin
-- precio tapaba el de una falla de la tarde, como unas claves anuladas.
alter table public.pedido_de_precios add column falla_avisada_el date;

-- true la primera vez de cada día argentino, false el resto. La usa solo el
-- proceso de precios, en el aviso de falla.
create function public.reservar_aviso_de_falla_del_dia() returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  update public.pedido_de_precios
  set falla_avisada_el = v_hoy
  where falla_avisada_el is distinct from v_hoy;
  return found;
end;
$$;

revoke execute on function public.reservar_aviso_de_falla_del_dia() from public, anon, authenticated;
grant execute on function public.reservar_aviso_de_falla_del_dia() to carga_precios;
