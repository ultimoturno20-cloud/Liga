-- Inscripción online a las fechas: los jugadores se anotan desde la web antes de la fecha,
-- con cupo máximo (si se llena, quedan en lista de espera) y pago anticipado opcional
-- con créditos de tienda o por transferencia al alias de la liga.
--
-- La inscripción vive en su propia tabla y no toca event_players: el día de la fecha cada
-- jugador sigue haciendo check-in (QR o el organizador), así la asistencia, la tabla de
-- temporada y los reportes cuentan solo a los que jugaron.

alter table public.leagues
  add column payment_alias text check (payment_alias is null or char_length(payment_alias) between 3 and 60);

alter table public.events
  add column capacity int check (capacity is null or capacity between 2 and 512),  -- null = sin cupo
  add column entry_fee int not null default 0 check (entry_fee between 0 and 10000000), -- en pesos; 0 = gratis
  add column registration_open boolean not null default true;

create table public.event_registrations (
  event_id uuid not null references public.events (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  status text not null default 'registered' check (status in ('registered', 'waitlist', 'cancelled')),
  payment text not null default 'venue' check (payment in ('venue', 'credits', 'transfer')),
  paid boolean not null default false,
  paid_amount int not null default 0 check (paid_amount >= 0),
  transfer_ref text check (transfer_ref is null or char_length(transfer_ref) <= 80),
  created_at timestamptz not null default now(),  -- orden de llegada (para la lista de espera)
  updated_at timestamptz not null default now(),
  primary key (event_id, player_id)
);
create index event_registrations_event_idx on public.event_registrations (event_id, status, created_at);

alter table public.credit_transactions
  add column registration_event_id uuid references public.events (id) on delete set null;

alter table public.event_registrations enable row level security;
-- Cada jugador ve la suya y el staff ve todas. La lista pública (solo nombres) sale de event_signups().
create policy "ver mi inscripcion" on public.event_registrations for select to authenticated
  using (player_id = my_player_id() or is_staff());
create policy "staff inscripciones" on public.event_registrations for all to authenticated
  using (is_staff()) with check (is_staff());
-- Los jugadores se anotan, pagan y se bajan solo con las funciones de abajo.

-- Cupo efectivo: el de la fecha o, si no tiene, el de la liga.
create or replace function public.event_capacity(p_event uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(e.capacity, l.capacity) from events e join leagues l on l.id = e.league_id where e.id = p_event;
$$;

-- Lista pública de anotados: nombre, estado y orden. Sin datos de pago.
create or replace function public.event_signups(p_event uuid)
returns table (player_id uuid, display_name text, status text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.player_id, p.display_name, r.status, r.created_at
    from event_registrations r join players p on p.id = r.player_id
   where r.event_id = p_event and r.status <> 'cancelled'
   order by r.status = 'waitlist', r.created_at;
$$;

-- Si se libera un lugar, pasa el primero de la lista de espera.
create or replace function public.promote_waitlist(p_event uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  cap int := event_capacity(p_event);
  taken int;
  nxt uuid;
begin
  loop
    select count(*) into taken from event_registrations where event_id = p_event and status = 'registered';
    exit when cap is not null and taken >= cap;
    select player_id into nxt from event_registrations
     where event_id = p_event and status = 'waitlist' order by created_at limit 1;
    exit when nxt is null;
    update event_registrations set status = 'registered', updated_at = now() where event_id = p_event and player_id = nxt;
  end loop;
end $$;

-- El jugador se anota. Devuelve 'registered' o 'waitlist'.
create or replace function public.register_for_event(p_event uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := my_player_id();
  ev events;
  cap int;
  taken int;
  prev event_registrations;
  st text;
begin
  if me is null then raise exception 'Tenés que iniciar sesión con tu cuenta de jugador'; end if;
  perform pg_advisory_xact_lock(hashtext('signup:' || p_event::text));
  select * into ev from events where id = p_event;
  if not found then raise exception 'Fecha inexistente'; end if;
  if ev.status not in ('scheduled', 'checkin') then raise exception 'La fecha ya empezó'; end if;
  if not ev.registration_open then raise exception 'La inscripción está cerrada'; end if;
  select * into prev from event_registrations where event_id = p_event and player_id = me;
  if found and prev.status <> 'cancelled' then raise exception 'Ya estás anotado'; end if;
  cap := event_capacity(p_event);
  select count(*) into taken from event_registrations where event_id = p_event and status = 'registered';
  st := case when cap is not null and taken >= cap then 'waitlist' else 'registered' end;
  insert into event_registrations (event_id, player_id, status)
  values (p_event, me, st)
  on conflict (event_id, player_id) do update
    set status = excluded.status, payment = 'venue', paid = false, paid_amount = 0, transfer_ref = null,
        created_at = now(), updated_at = now();
  return st;
end $$;

-- Pago anticipado con créditos de tienda: se descuenta en el momento.
create or replace function public.pay_registration_credits(p_event uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := my_player_id();
  r event_registrations;
  ev events;
  bal int;
begin
  if me is null then raise exception 'Tenés que iniciar sesión'; end if;
  perform pg_advisory_xact_lock(hashtext('credits:' || me::text));
  select * into r from event_registrations where event_id = p_event and player_id = me for update;
  if not found or r.status = 'cancelled' then raise exception 'No estás anotado en esta fecha'; end if;
  if r.status = 'waitlist' then raise exception 'Estás en lista de espera: pagás cuando se libere un lugar'; end if;
  if r.paid then raise exception 'Ya está paga'; end if;
  select * into ev from events where id = p_event;
  if ev.status = 'finished' then raise exception 'La fecha ya terminó'; end if;
  if ev.entry_fee <= 0 then raise exception 'Esta fecha es gratis'; end if;
  select coalesce(sum(amount), 0) into bal from credit_transactions where player_id = me;
  if bal < ev.entry_fee then raise exception 'No te alcanzan los créditos'; end if;
  insert into credit_transactions (player_id, amount, reason, league_id, event_id, registration_event_id, created_by)
    values (me, -ev.entry_fee, 'Inscripción fecha ' || ev.number, ev.league_id, ev.id, ev.id, auth.uid());
  update event_registrations
     set payment = 'credits', paid = true, paid_amount = ev.entry_fee, transfer_ref = null, updated_at = now()
   where event_id = p_event and player_id = me;
end $$;

-- Aviso de transferencia: el jugador dice que transfirió y el organizador lo confirma.
create or replace function public.notify_registration_transfer(p_event uuid, p_ref text) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := my_player_id();
  r event_registrations;
begin
  if me is null then raise exception 'Tenés que iniciar sesión'; end if;
  select * into r from event_registrations where event_id = p_event and player_id = me for update;
  if not found or r.status = 'cancelled' then raise exception 'No estás anotado en esta fecha'; end if;
  if r.paid then raise exception 'Ya está paga'; end if;
  update event_registrations
     set payment = 'transfer', transfer_ref = nullif(left(btrim(coalesce(p_ref, '')), 80), ''), updated_at = now()
   where event_id = p_event and player_id = me;
end $$;

-- Bajarse (el jugador) o dar de baja a alguien (staff). Si pagó con créditos, se devuelven.
-- Si pagó por transferencia, queda marcado para que el organizador la devuelva.
create or replace function public.cancel_registration(p_event uuid, p_player uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  who uuid := coalesce(p_player, my_player_id());
  r event_registrations;
  ev events;
begin
  if who is null then raise exception 'Tenés que iniciar sesión'; end if;
  if who is distinct from my_player_id() and not is_staff() then raise exception 'Solo el organizador puede dar de baja a otros'; end if;
  perform pg_advisory_xact_lock(hashtext('signup:' || p_event::text));
  select * into ev from events where id = p_event;
  if not found then raise exception 'Fecha inexistente'; end if;
  if ev.status not in ('scheduled', 'checkin') and not is_staff() then raise exception 'La fecha ya empezó'; end if;
  select * into r from event_registrations where event_id = p_event and player_id = who for update;
  if not found or r.status = 'cancelled' then raise exception 'No está anotado'; end if;
  if r.paid and r.payment = 'credits' and r.paid_amount > 0 then
    insert into credit_transactions (player_id, amount, reason, league_id, event_id, registration_event_id, created_by)
      values (who, r.paid_amount, 'Devolución: inscripción fecha ' || ev.number, ev.league_id, ev.id, ev.id, auth.uid());
    update event_registrations set paid = false, paid_amount = 0 where event_id = p_event and player_id = who;
  end if;
  update event_registrations set status = 'cancelled', updated_at = now() where event_id = p_event and player_id = who;
  perform promote_waitlist(p_event);
end $$;

-- Si el organizador agranda el cupo, entran los de la lista de espera.
create or replace function public.events_capacity_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform promote_waitlist(new.id);
  return new;
end $$;
create trigger events_capacity_changed
  after update of capacity on public.events
  for each row when (new.capacity is distinct from old.capacity)
  execute function public.events_capacity_changed();

revoke execute on function public.event_capacity(uuid) from public;
revoke execute on function public.promote_waitlist(uuid) from public, anon, authenticated;
revoke execute on function public.events_capacity_changed() from public, anon, authenticated;
revoke execute on function public.register_for_event(uuid) from public, anon;
revoke execute on function public.pay_registration_credits(uuid) from public, anon;
revoke execute on function public.notify_registration_transfer(uuid, text) from public, anon;
revoke execute on function public.cancel_registration(uuid, uuid) from public, anon;
grant execute on function public.event_capacity(uuid) to anon, authenticated;
grant execute on function public.event_signups(uuid) to anon, authenticated;
grant execute on function public.register_for_event(uuid) to authenticated;
grant execute on function public.pay_registration_credits(uuid) to authenticated;
grant execute on function public.notify_registration_transfer(uuid, text) to authenticated;
grant execute on function public.cancel_registration(uuid, uuid) to authenticated;
