-- T1 (precio de USA y cripto). El mercado en el que cotiza cada instrumento:
-- Argentina, USA o Cripto (C161 a C165). Hoy nada distingue una acción
-- argentina en dólares (YPFD) de una de USA (CRM), y de eso depende a qué
-- fuente se le pide el precio.

-- Catálogo fijo, como tipo_instrumento: los códigos los usan las reglas.
-- solo_dolares dice que ese mercado no admite pesos; lo lee el formulario, y
-- el control instrumento_solo_dolares dice lo mismo (un test lo compara).
create table public.mercado (
  codigo text primary key,
  nombre text not null,
  solo_dolares boolean not null default false,
  constraint mercado_codigo_valido check (codigo ~ '^[A-Z]+$'),
  constraint mercado_nombre_no_vacio check (length(trim(nombre)) > 0)
);

insert into public.mercado (codigo, nombre, solo_dolares) values
  ('ARG', 'Argentina', false),
  ('USA', 'USA', true),
  ('CRIPTO', 'Cripto', true);

-- Qué mercados admite cada tipo, y cuál arranca elegido. El formulario
-- pregunta el mercado solo si el tipo admite más de uno (C161, C162).
create table public.tipo_mercado (
  tipo text not null,
  mercado text not null,
  por_defecto boolean not null default false,
  constraint tipo_mercado_pk primary key (tipo, mercado),
  constraint tipo_mercado_tipo_fk foreign key (tipo) references public.tipo_instrumento (codigo) on delete no action,
  constraint tipo_mercado_mercado_fk foreign key (mercado) references public.mercado (codigo) on delete no action
);

create unique index tipo_mercado_un_por_defecto on public.tipo_mercado (tipo) where por_defecto;

insert into public.tipo_mercado (tipo, mercado, por_defecto) values
  ('ACCION', 'ARG', true),
  ('ACCION', 'USA', false),
  ('ETF', 'ARG', false),
  ('ETF', 'USA', true),
  ('CEDEAR', 'ARG', true),
  ('ON', 'ARG', true),
  ('FCI', 'ARG', true),
  ('CRIPTO', 'CRIPTO', true);

select public.agregar_autoria(tabla)
from unnest(array['public.mercado', 'public.tipo_mercado']::regclass[]) as tabla;

alter table public.mercado enable row level security;
alter table public.tipo_mercado enable row level security;
create policy solo_miembros on public.mercado for all to authenticated
  using ((select public.es_miembro())) with check ((select public.es_miembro()));
create policy solo_miembros on public.tipo_mercado for all to authenticated
  using ((select public.es_miembro())) with check ((select public.es_miembro()));
-- Catálogos fijos: la app solo los lee.
grant select on public.mercado, public.tipo_mercado to authenticated;

-- Una cripto en pesos no tiene a dónde ir: Alpaca la cotiza solo contra el
-- dólar, y pasarla sola a dólares cambiaría la moneda de sus operaciones. Se
-- corta acá, con los tickers, para corregirla antes de subir (C165).
do $$
declare
  v_tickers text;
begin
  select string_agg(ticker, ', ' order by ticker) into v_tickers
  from public.instrumento
  where tipo = 'CRIPTO' and moneda <> 'USD';
  if v_tickers is not null then
    raise exception 'Hay cripto cargadas en pesos: %. Toda cripto va en dólares. Corregilas antes de subir este cambio', v_tickers;
  end if;
end;
$$;

-- Lo ya cargado toma el mercado por defecto de su tipo. Un ETF en pesos queda
-- en Argentina, porque USA en pesos no se permite (C165).
alter table public.instrumento add column mercado text;

update public.instrumento i
set mercado = case
  when i.tipo = 'ETF' and i.moneda <> 'USD' then 'ARG'
  else (select tm.mercado from public.tipo_mercado tm where tm.tipo = i.tipo and tm.por_defecto)
end;

-- Sin mercado, el de su tipo: así la carga de un CEDEAR, una ON, un FCI o una
-- cripto no tiene que mandarlo (C162). Si se le cambia el tipo y el mercado
-- que tenía no va con el nuevo, toma el del tipo nuevo.
-- security definer: lee el catálogo aunque quien guarda no lo vea. Si no es del
-- grupo, el RLS de instrumento lo rechaza igual, con su error de siempre.
create function public.poner_mercado_por_defecto() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.mercado is null or (
    tg_op = 'UPDATE'
    and new.tipo is distinct from old.tipo
    and new.mercado is not distinct from old.mercado
    and not exists (select 1 from public.tipo_mercado tm where tm.tipo = new.tipo and tm.mercado = new.mercado)
  ) then
    select tm.mercado into new.mercado
    from public.tipo_mercado tm
    where tm.tipo = new.tipo and tm.por_defecto;
    -- Un tipo que no existe no tiene mercado: sin esto, el error sería "falta
    -- el mercado" en lugar del de la clave foránea del tipo.
    if new.mercado is null then
      raise exception using
        errcode = '23503',
        constraint = 'instrumento_tipo_fk',
        message = 'insert or update on table "instrumento" violates foreign key constraint "instrumento_tipo_fk"',
        detail = format('Key (tipo)=(%s) is not present in table "tipo_instrumento".', new.tipo);
    end if;
  end if;
  return new;
end;
$$;

create trigger instrumento_mercado_por_defecto
  before insert or update of tipo, mercado on public.instrumento
  for each row execute function public.poner_mercado_por_defecto();

alter table public.instrumento
  alter column mercado set not null,
  add constraint instrumento_tipo_mercado_fk foreign key (tipo, mercado)
    references public.tipo_mercado (tipo, mercado) on delete no action,
  -- Regla 2: lo de USA y la cripto cotiza en dólares (C163).
  add constraint instrumento_solo_dolares check (mercado not in ('USA', 'CRIPTO') or moneda = 'USD');

-- Cambiar el mercado cambia la fuente: los precios guardados son de otra
-- fuente y se borran, como al cambiar el ticker o la moneda (C164).
drop trigger instrumento_borrar_precios on public.instrumento;
create trigger instrumento_borrar_precios
  before update of ticker, moneda, mercado on public.instrumento
  for each row
  when (
    old.ticker is distinct from new.ticker
    or old.moneda is distinct from new.moneda
    or old.mercado is distinct from new.mercado
  )
  execute function public.borrar_precios_del_instrumento();

revoke execute on function public.poner_mercado_por_defecto() from public, anon, authenticated;
