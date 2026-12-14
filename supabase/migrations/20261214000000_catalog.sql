-- Catálogo de canje: productos que se pagan con créditos de tienda y pedidos de canje.
-- Al pedir, los créditos se descuentan en el momento (quedan reservados) y se baja el stock.
-- Si el organizador rechaza o el jugador cancela, se devuelven.

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  description text check (description is null or char_length(description) <= 400),
  category text not null default 'Sellado' check (char_length(category) between 1 and 40),
  price int not null check (price > 0),
  stock int check (stock is null or stock >= 0), -- null = sin límite
  image_path text check (image_path is null or image_path ~ '^[A-Za-z0-9._/-]{1,120}$'),
  active boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table public.redemptions (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete restrict,
  player_id uuid not null references public.players (id) on delete cascade,
  price int not null check (price > 0),
  status text not null default 'pending' check (status in ('pending', 'delivered', 'rejected', 'cancelled')),
  note text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references public.profiles (id)
);
create index redemptions_player_idx on public.redemptions (player_id);
create index redemptions_status_idx on public.redemptions (status);

alter table public.credit_transactions add column redemption_id uuid references public.redemptions (id) on delete set null;

alter table public.products enable row level security;
alter table public.redemptions enable row level security;

create policy "catalogo visible" on public.products for select using (active or is_staff());
create policy "staff productos" on public.products for all to authenticated using (is_staff()) with check (is_staff());
create policy "ver mis canjes" on public.redemptions for select to authenticated using (player_id = my_player_id() or is_staff());
-- Los canjes se crean y cambian solo con las funciones de abajo.

-- Pedir un canje: valida stock y saldo, descuenta créditos y stock en una sola transacción.
create or replace function public.request_redemption(p_product uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := my_player_id();
  prod products;
  bal int;
  rid uuid;
begin
  if me is null then raise exception 'Tenés que iniciar sesión con tu cuenta de jugador'; end if;
  select * into prod from products where id = p_product for update;
  if not found or not prod.active then raise exception 'Ese producto no está disponible'; end if;
  if prod.stock is not null and prod.stock < 1 then raise exception 'No queda stock de ese producto'; end if;
  perform pg_advisory_xact_lock(hashtext('credits:' || me::text));
  select coalesce(sum(amount), 0) into bal from credit_transactions where player_id = me;
  if bal < prod.price then raise exception 'No te alcanzan los créditos'; end if;
  insert into redemptions (product_id, player_id, price) values (prod.id, me, prod.price) returning id into rid;
  insert into credit_transactions (player_id, amount, reason, redemption_id, created_by)
    values (me, -prod.price, 'Canje: ' || prod.name, rid, auth.uid());
  if prod.stock is not null then update products set stock = stock - 1 where id = prod.id; end if;
  return rid;
end $$;

-- Cerrar un canje pendiente. Staff: entregar o rechazar. Jugador: cancelar el suyo.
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
    select name into pname from products where id = r.product_id;
    insert into credit_transactions (player_id, amount, reason, redemption_id, created_by)
      values (r.player_id, r.price,
              case when p_status = 'rejected' then 'Devolución: canje rechazado (' else 'Devolución: canje cancelado (' end || pname || ')',
              r.id, auth.uid());
    update products set stock = stock + 1 where id = r.product_id and stock is not null;
  end if;
end $$;

revoke execute on function public.request_redemption(uuid) from public, anon;
revoke execute on function public.resolve_redemption(uuid, text, text) from public, anon;
grant execute on function public.request_redemption(uuid) to authenticated;
grant execute on function public.resolve_redemption(uuid, text, text) to authenticated;

-- Fotos de productos: bucket público, solo el staff sube.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('products', 'products', true, 2097152, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;
create policy "staff sube productos" on storage.objects for insert to authenticated with check (bucket_id = 'products' and is_staff());
create policy "staff cambia productos" on storage.objects for update to authenticated using (bucket_id = 'products' and is_staff());
create policy "staff borra productos" on storage.objects for delete to authenticated using (bucket_id = 'products' and is_staff());

-- Carga inicial desde el relevamiento de precios (dic 2026, mediana en tiendas TCG argentinas).
-- Quedan ocultos hasta que el organizador revise precio y stock y los active.
insert into products (name, description, category, price, stock, active, sort) values
  ('ETB Delta Reign', 'Elite Trainer Box en inglés.', 'Elite Trainer Box', 175000, null, false, 10),
  ('ETB 30th Celebration', 'Elite Trainer Box del 30° aniversario, en inglés.', 'Elite Trainer Box', 314000, null, false, 20),
  ('30th Celebration Poster Collection', 'Colección con póster del 30° aniversario.', 'Colecciones', 100000, null, false, 30),
  ('Blister x3 Delta Reign', 'Blister de 3 sobres con carta promo (Seel), en inglés.', 'Sobres y blisters', 53000, null, false, 40),
  ('UPC 30th Celebration Day (Espeon ex)', 'Ultra Premium Collection del 30° aniversario.', 'Premium', 940000, null, false, 50),
  ('UPC Team Rocket''s Moltres ex', 'Ultra Premium Collection.', 'Premium', 516000, null, false, 60),
  ('SPC Prismatic Evolutions', 'Super-Premium Collection.', 'Premium', 532000, null, false, 70);
