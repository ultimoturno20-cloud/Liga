-- Pausa del canje con el stock de la tienda: con paused = true el catálogo no muestra el stock
-- y no se pueden pedir canjes nuevos. Los canjes ya pedidos se pueden seguir entregando o rechazando.
-- Reactivar: update private.store_link set paused = false;
alter table private.store_link add column if not exists paused boolean not null default false;
update private.store_link set paused = true, updated_at = now();

create or replace function public.store_paused()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select paused from private.store_link where id), false);
$$;
revoke execute on function public.store_paused() from public;
grant execute on function public.store_paused() to anon, authenticated;

create or replace function public.store_catalog()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from private.store_link where not paused) then return '[]'::jsonb; end if;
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
  if public.store_paused() then raise exception 'El canje de cartas con créditos está pausado por ahora'; end if;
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
