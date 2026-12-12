-- Listas de mazos por fecha.
-- El jugador carga o cambia la suya hasta que la fecha termina.
-- Las listas de los demás se ven recién cuando la fecha terminó.

create table public.decklists (
  event_id uuid not null references public.events (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  archetype text not null check (char_length(archetype) between 1 and 60),
  list text check (list is null or char_length(list) <= 6000),
  updated_at timestamptz not null default now(),
  primary key (event_id, player_id)
);
create index decklists_player_idx on public.decklists (player_id);

alter table public.decklists enable row level security;

-- La fecha no terminó y quien llama está anotado en ella.
create or replace function public.event_open(p_event uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from events where id = p_event and status <> 'finished')
     and exists (select 1 from event_players where event_id = p_event and player_id = my_player_id());
$$;
revoke execute on function public.event_open(uuid) from public, anon;
grant execute on function public.event_open(uuid) to authenticated;

create policy "ver listas" on public.decklists for select using (
  is_staff()
  or player_id = my_player_id()
  or exists (select 1 from public.events e where e.id = event_id and e.status = 'finished')
);
create policy "cargar mi lista" on public.decklists for insert to authenticated
  with check (player_id = my_player_id() and event_open(event_id));
create policy "cambiar mi lista" on public.decklists for update to authenticated
  using (player_id = my_player_id() and event_open(event_id))
  with check (player_id = my_player_id() and event_open(event_id));
create policy "staff listas" on public.decklists for all to authenticated
  using (is_staff()) with check (is_staff());
