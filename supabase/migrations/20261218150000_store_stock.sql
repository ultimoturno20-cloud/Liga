-- Canje de créditos con el stock de la tienda (Admin 2.0, otro proyecto de Supabase).
--
-- Las cartas del stock aparecen en Catálogo → Singles. Al canjear, esta base le pide a la de la
-- tienda que reserve la unidad y, en la misma transacción, descuenta los créditos: si la tienda
-- dice que no (sin stock, sin saldo, sin conexión), no se descuenta nada.
-- Entregar o rechazar desde Panel → Catálogo le avisa a la tienda (sale del stock o se libera).
-- 1 crédito = 1 peso: el precio es el precio de venta de la tienda en el momento del canje.

create extension if not exists http with schema extensions;

-- Conexión con la tienda. Va en un esquema que la API no expone: la clave no sale de la base.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.store_link (
  id boolean primary key default true check (id),
  url text not null,          -- https://<ref>.supabase.co de la tienda
  api_key text not null,      -- clave publicable de la tienda
  token text not null,        -- clave compartida (en la tienda queda solo su hash)
  updated_at timestamptz not null default now()
);

-- Canjes de cartas del stock: no tienen producto de la liga, guardan qué carta era.
alter table public.redemptions alter column product_id drop not null;
alter table public.redemptions
  add column stock_item_id uuid,
  add column item_name text check (item_name is null or char_length(item_name) <= 200),
  add column item_detail text check (item_detail is null or char_length(item_detail) <= 200),
  add column item_image text check (item_image is null or item_image ~ '^https://'),
  add constraint redemptions_has_item check (product_id is not null or stock_item_id is not null);

-- Llama a una función de la tienda y devuelve su respuesta. Si la tienda da error, lo repite tal cual.
create or replace function private.store_call(p_fn text, p_args jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  l private.store_link;
  res extensions.http_response;
  body jsonb;
begin
  select * into l from private.store_link where id;
  if not found then raise exception 'El catálogo todavía no está conectado con el stock de la tienda'; end if;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '8000');
  begin
    res := extensions.http((
      'POST',
      l.url || '/rest/v1/rpc/' || p_fn,
      array[extensions.http_header('apikey', l.api_key)],
      'application/json',
      (p_args || jsonb_build_object('p_token', l.token))::text
    )::extensions.http_request);
  exception when others then
    raise exception 'No se pudo hablar con la tienda. Probá de nuevo en un rato.';
  end;
  begin
    body := nullif(res.content, '')::jsonb;
  exception when others then
    body := null;
  end;
  if res.status >= 400 then
    raise exception '%', coalesce(body ->> 'message', 'La tienda respondió con un error (' || res.status || ')');
  end if;
  return body;
end;
$$;
revoke execute on function private.store_call(text, jsonb) from public, anon, authenticated;

-- Cartas del stock que se pueden canjear (publicadas, con unidades libres y precio).
create or replace function public.store_catalog()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from private.store_link) then return '[]'::jsonb; end if;
  return coalesce(private.store_call('liga_catalog', '{}'::jsonb), '[]'::jsonb);
end;
$$;

-- Canjear una carta del stock.
create or replace function public.request_store_redemption(p_item uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := my_player_id();
  pname text;
  bal int;
  rid uuid := gen_random_uuid();  -- id del canje: es la referencia de la reserva en la tienda
  info jsonb;
  price int;
begin
  if me is null then raise exception 'Tenés que iniciar sesión con tu cuenta de jugador'; end if;
  select display_name into pname from players where id = me;
  perform pg_advisory_xact_lock(hashtext('credits:' || me::text));
  select coalesce(sum(amount), 0) into bal from credit_transactions where player_id = me;
  if bal <= 0 then raise exception 'No te alcanzan los créditos'; end if;

  -- La tienda reserva la unidad y valida que el precio entre en el saldo.
  info := private.store_call('liga_reserve', jsonb_build_object('p_ref', rid, 'p_item', p_item, 'p_player', pname, 'p_max_price', bal));
  price := (info ->> 'price')::int;
  if price is null or price <= 0 or price > bal then
    perform private.store_call('liga_release', jsonb_build_object('p_ref', rid));
    raise exception 'No te alcanzan los créditos';
  end if;

  begin
    insert into redemptions (id, player_id, price, stock_item_id, item_name, item_detail, item_image)
    values (rid, me, price, p_item, left(info ->> 'name', 200), left(nullif(info ->> 'detail', ''), 200),
            case when info ->> 'image_url' ~ '^https://' then left(info ->> 'image_url', 500) end);
  exception when others then
    -- No quedó el canje: se libera la reserva en la tienda.
    perform private.store_call('liga_release', jsonb_build_object('p_ref', rid));
    raise;
  end;
  insert into credit_transactions (player_id, amount, reason, redemption_id, created_by)
    values (me, -price, left('Canje: ' || (info ->> 'name'), 200), rid, auth.uid());
  return rid;
end $$;

-- Cerrar un canje pendiente. Staff: entregar o rechazar. Jugador: cancelar el suyo.
-- Si es una carta del stock, se le avisa a la tienda al final: si la tienda falla, no cambia nada.
create or replace function public.resolve_redemption(p_id uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  r redemptions;
  pname text;
begin
  select * into r from redemptions where id = p_id for update;
  if not found then raise exception 'Canje inexistente'; end if;
  if r.status <> 'pending' then raise exception 'Ese canje ya está cerrado'; end if;
  if p_status = 'cancelled' then
    if r.player_id is distinct from my_player_id() then raise exception 'Solo podés cancelar tus canjes'; end if;
  elsif p_status in ('delivered', 'rejected') then
    if not is_staff() then raise exception 'Solo el organizador puede hacer esto'; end if;
  else
    raise exception 'Estado inválido';
  end if;
  update redemptions set status = p_status, note = nullif(btrim(coalesce(p_note, '')), ''), decided_at = now(), decided_by = auth.uid()
   where id = p_id;
  if p_status in ('rejected', 'cancelled') then
    if r.product_id is not null then
      select name into pname from products where id = r.product_id;
      update products set stock = stock + 1 where id = r.product_id and stock is not null;
    else
      pname := r.item_name;
    end if;
    insert into credit_transactions (player_id, amount, reason, redemption_id, created_by)
      values (r.player_id, r.price,
              left(case when p_status = 'rejected' then 'Devolución: canje rechazado (' else 'Devolución: canje cancelado (' end || coalesce(pname, 'carta') || ')', 200),
              r.id, auth.uid());
  end if;
  if r.stock_item_id is not null then
    perform private.store_call(
      case when p_status = 'delivered' then 'liga_deliver' else 'liga_release' end,
      jsonb_build_object('p_ref', r.id)
    );
  end if;
end $$;

revoke execute on function public.store_catalog() from public;
revoke execute on function public.request_store_redemption(uuid) from public, anon;
grant execute on function public.store_catalog() to anon, authenticated;
grant execute on function public.request_store_redemption(uuid) to authenticated;
