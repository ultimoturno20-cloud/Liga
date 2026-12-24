-- Pago de la entrada de quienes juegan sin haberse anotado online (los que llegan por TOM,
-- por el QR o que carga el organizador). Lo de los anotados sigue en event_registrations.
--
-- Va en una tabla aparte y no en event_players porque event_players es pública.

create table public.event_payments (
  event_id uuid not null,
  player_id uuid not null,
  method text not null check (method in ('cash', 'transfer')),
  amount int not null check (amount > 0),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (event_id, player_id),
  -- Si se unen dos jugadores (merge_players), el pago pasa con su lugar en la fecha.
  foreign key (event_id, player_id) references public.event_players (event_id, player_id)
    on update cascade on delete cascade
);

alter table public.event_payments enable row level security;
create policy "staff pagos" on public.event_payments for all to authenticated
  using (is_staff()) with check (is_staff());

-- Marca la entrada como paga ('cash' o 'transfer') o la desmarca (null).
-- Guarda el precio que tiene la fecha en ese momento.
create or replace function public.set_entry_payment(p_event uuid, p_player uuid, p_method text) returns void
language plpgsql security definer set search_path = public as $$
declare
  fee int;
  r event_registrations;
begin
  if not is_staff() then raise exception 'Solo el organizador puede marcar pagos'; end if;
  if p_method is not null and p_method not in ('cash', 'transfer') then raise exception 'Forma de pago inválida'; end if;
  select entry_fee into fee from events where id = p_event;
  if not found then raise exception 'Fecha inexistente'; end if;
  if p_method is not null and fee <= 0 then raise exception 'Cargá primero el precio de la entrada'; end if;

  select * into r from event_registrations
   where event_id = p_event and player_id = p_player and status <> 'cancelled' for update;
  if found then
    if r.paid and r.payment = 'credits' then raise exception 'Ya pagó con créditos'; end if;
    update event_registrations
       set payment = case when p_method = 'transfer' or (p_method is null and transfer_ref is not null) then 'transfer' else 'venue' end,
           paid = p_method is not null,
           paid_amount = case when p_method is null then 0 else fee end,
           updated_at = now()
     where event_id = p_event and player_id = p_player;
    delete from event_payments where event_id = p_event and player_id = p_player;
  elsif p_method is null then
    delete from event_payments where event_id = p_event and player_id = p_player;
  else
    if not exists (select 1 from event_players where event_id = p_event and player_id = p_player) then
      raise exception 'Ese jugador no está en la fecha';
    end if;
    insert into event_payments (event_id, player_id, method, amount, created_by)
    values (p_event, p_player, p_method, fee, auth.uid())
    on conflict (event_id, player_id) do update
      set method = excluded.method, amount = excluded.amount, created_by = excluded.created_by, created_at = now();
  end if;
end $$;
revoke execute on function public.set_entry_payment(uuid, uuid, text) from public, anon;
grant execute on function public.set_entry_payment(uuid, uuid, text) to authenticated;

-- Al unir dos jugadores que figuran en la misma fecha queda un solo lugar, y el pago del otro
-- se perdería sin avisar: se frena la unión hasta que el organizador lo pase.
create or replace function public.guard_player_payments() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  select e.number into n from event_payments p join events e on e.id = p.event_id where p.player_id = old.id limit 1;
  if found then
    raise exception '% tiene un pago cargado en la fecha %. El organizador tiene que pasarlo al otro jugador desde Pagos antes de unirlos.', old.display_name, n;
  end if;
  return old;
end $$;
revoke execute on function public.guard_player_payments() from public, anon, authenticated;
create trigger guard_player_payments before delete on public.players
  for each row execute function public.guard_player_payments();
