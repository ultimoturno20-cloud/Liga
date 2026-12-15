-- Cierre de temporada: premios en créditos para el top 8 de la tabla y la tabla final congelada.

alter table public.leagues
  add column season_prizes int[] not null default '{}',
  add column closed_at timestamptz;

-- Top 8 final de cada temporada, tal como quedó al cerrarla.
create table public.season_standings (
  league_id uuid not null references public.leagues (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  rank int not null check (rank >= 1),
  points int not null,
  events int not null,
  wins int not null,
  prize int not null default 0 check (prize >= 0),
  primary key (league_id, player_id),
  unique (league_id, rank)
);

alter table public.season_standings enable row level security;
create policy "tabla final visible" on public.season_standings for select using (true);

-- Cierra la temporada una sola vez: guarda el top, acredita los premios y marca la liga como terminada.
-- p_places: [{player_id, rank, points, events, wins, prize, reason}]
create or replace function public.close_season(p_league uuid, p_places jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  l leagues;
  p jsonb;
begin
  if not is_staff() then raise exception 'Solo el organizador puede cerrar la temporada'; end if;
  select * into l from leagues where id = p_league for update;
  if not found then raise exception 'Liga inexistente'; end if;
  if l.closed_at is not null then raise exception 'La temporada ya está cerrada'; end if;
  if exists (select 1 from events where league_id = p_league and status in ('checkin', 'running')) then
    raise exception 'Hay una fecha en juego: cerrala antes de cerrar la temporada';
  end if;
  if jsonb_array_length(coalesce(p_places, '[]')) = 0 then raise exception 'La tabla está vacía'; end if;

  for p in select * from jsonb_array_elements(p_places) loop
    insert into season_standings (league_id, player_id, rank, points, events, wins, prize)
    values (p_league, (p->>'player_id')::uuid, (p->>'rank')::int, (p->>'points')::int,
            (p->>'events')::int, (p->>'wins')::int, greatest(0, coalesce((p->>'prize')::int, 0)));
    if coalesce((p->>'prize')::int, 0) > 0 then
      insert into credit_transactions (player_id, amount, reason, league_id, created_by)
      values ((p->>'player_id')::uuid, (p->>'prize')::int, p->>'reason', p_league, auth.uid());
    end if;
  end loop;

  update leagues set status = 'finished', closed_at = now() where id = p_league;
end $$;

revoke execute on function public.close_season(uuid, jsonb) from public, anon;
grant execute on function public.close_season(uuid, jsonb) to authenticated;
