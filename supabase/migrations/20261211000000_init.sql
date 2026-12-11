-- UltimoTurno Liga: esquema inicial.
-- Tablas, permisos por fila (RLS) y funciones para reportar resultados y check-in.

create extension if not exists pgcrypto;

-- Perfiles ------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  role text not null default 'player' check (role in ('player', 'organizer', 'admin')),
  created_at timestamptz not null default now()
);

-- Un jugador puede existir sin cuenta (por ejemplo, importado desde TOM)
-- y vincularse después a un perfil.
create table public.players (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  display_name text not null,
  pokemon_id text unique,         -- Player ID de Play! Pokémon
  tcg_live_user text,             -- usuario de Pokémon TCG Live
  created_at timestamptz not null default now()
);

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('organizer', 'admin'));
$$;

create or replace function public.my_player_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from players where profile_id = auth.uid();
$$;

-- Al registrarse se crea el perfil y su jugador.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_name text := coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''),
                          nullif(new.raw_user_meta_data ->> 'full_name', ''),
                          split_part(new.email, '@', 1));
begin
  insert into profiles (id, display_name) values (new.id, v_name);
  insert into players (profile_id, display_name, tcg_live_user, pokemon_id)
  values (new.id, v_name,
          nullif(new.raw_user_meta_data ->> 'tcg_live_user', ''),
          nullif(new.raw_user_meta_data ->> 'pokemon_id', ''))
  on conflict (pokemon_id) do nothing;
  -- Si el Player ID ya existía (importado de TOM), se vincula a la cuenta.
  if not exists (select 1 from players where profile_id = new.id) then
    update players set profile_id = new.id
     where pokemon_id = new.raw_user_meta_data ->> 'pokemon_id' and profile_id is null;
  end if;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Ligas y fechas -------------------------------------------------------------
create table public.leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('local', 'live')),
  status text not null default 'upcoming' check (status in ('upcoming', 'active', 'finished')),
  description text,
  format text not null default 'Estándar',
  starts_on date,
  ends_on date,
  best_of int not null default 1 check (best_of in (1, 3)),
  top_cut int not null default 0 check (top_cut in (0, 2, 4, 8, 16)),
  rounds_override int check (rounds_override between 1 and 12),
  season_points int[] not null default '{25,18,15,12,10,8,6,4}',
  credit_prizes int[] not null default '{}',
  capacity int,
  created_at timestamptz not null default now()
);

create table public.league_members (
  league_id uuid not null references public.leagues (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (league_id, player_id)
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  number int not null,
  starts_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'checkin', 'running', 'finished')),
  total_rounds int,
  round_minutes int not null default 50,
  checkin_code text not null default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  tom_sanction_id text,
  created_at timestamptz not null default now(),
  unique (league_id, number)
);

create table public.event_players (
  event_id uuid not null references public.events (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  checked_in boolean not null default false,
  dropped boolean not null default false,
  final_rank int,
  primary key (event_id, player_id)
);

create table public.rounds (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  number int not null,
  status text not null default 'running' check (status in ('running', 'finished')),
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  unique (event_id, number)
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  table_number int,
  player1_id uuid not null references public.players (id),
  player2_id uuid references public.players (id),          -- null = bye
  report1 text check (report1 in ('p1', 'p2', 'tie')),     -- lo que reportó el jugador 1
  report2 text check (report2 in ('p1', 'p2', 'tie')),     -- lo que reportó el jugador 2
  result text check (result in ('p1', 'p2', 'tie')),       -- resultado confirmado
  confirmed boolean not null default false,
  confirmed_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);
create index matches_event_idx on public.matches (event_id);
create index matches_round_idx on public.matches (round_id);

-- Créditos: libro de movimientos; el saldo es la suma.
create table public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  amount int not null check (amount <> 0),
  reason text not null,
  league_id uuid references public.leagues (id) on delete set null,
  event_id uuid references public.events (id) on delete set null,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index credit_player_idx on public.credit_transactions (player_id);

create view public.credit_balances with (security_invoker = true) as
  select player_id, sum(amount)::int as balance
    from public.credit_transactions group by player_id;

-- Funciones para jugadores ---------------------------------------------------

-- Un jugador reporta el resultado de su partida. Si confirmar = staff, se confirma directo.
create or replace function public.report_result(p_match uuid, p_result text) returns void
language plpgsql security definer set search_path = public as $$
declare
  m matches;
  me uuid := my_player_id();
begin
  if p_result not in ('p1', 'p2', 'tie') then raise exception 'Resultado inválido'; end if;
  select * into m from matches where id = p_match for update;
  if not found then raise exception 'Partida inexistente'; end if;
  if m.confirmed then raise exception 'El resultado ya fue confirmado'; end if;
  if me is null or (me <> m.player1_id and me is distinct from m.player2_id) then
    raise exception 'Solo los jugadores de la mesa pueden reportar';
  end if;
  if me = m.player1_id then
    update matches set report1 = p_result, updated_at = now() where id = p_match;
  else
    update matches set report2 = p_result, updated_at = now() where id = p_match;
  end if;
end $$;

-- El organizador confirma o define el resultado.
create or replace function public.confirm_result(p_match uuid, p_result text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Solo el organizador puede confirmar'; end if;
  if p_result not in ('p1', 'p2', 'tie') then raise exception 'Resultado inválido'; end if;
  update matches
     set result = p_result, confirmed = true, confirmed_by = auth.uid(), updated_at = now()
   where id = p_match and player2_id is not null;
end $$;

-- Check-in con el código QR de la fecha.
create or replace function public.check_in(p_event uuid, p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := my_player_id();
  ev events;
begin
  if me is null then raise exception 'Tenés que iniciar sesión'; end if;
  select * into ev from events where id = p_event;
  if not found then raise exception 'Fecha inexistente'; end if;
  if upper(trim(p_code)) <> ev.checkin_code then raise exception 'Código incorrecto'; end if;
  if ev.status not in ('scheduled', 'checkin') then raise exception 'El check-in está cerrado'; end if;
  insert into event_players (event_id, player_id, checked_in) values (p_event, me, true)
  on conflict (event_id, player_id) do update set checked_in = true;
end $$;

-- Permisos (RLS) -------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.players enable row level security;
alter table public.leagues enable row level security;
alter table public.league_members enable row level security;
alter table public.events enable row level security;
alter table public.event_players enable row level security;
alter table public.rounds enable row level security;
alter table public.matches enable row level security;
alter table public.credit_transactions enable row level security;

-- Lectura pública de lo que es de la liga (tablas, rondas, resultados).
create policy "ligas visibles" on public.leagues for select using (true);
create policy "fechas visibles" on public.events for select using (true);
create policy "rondas visibles" on public.rounds for select using (true);
create policy "partidas visibles" on public.matches for select using (true);
create policy "inscriptos visibles" on public.event_players for select using (true);
create policy "miembros visibles" on public.league_members for select using (true);
create policy "jugadores visibles" on public.players for select using (true);

-- Perfiles: cada uno ve y edita el suyo (sin cambiar su rol); el staff ve todos.
create policy "perfil propio" on public.profiles for select using (id = auth.uid() or is_staff());
create policy "editar perfil propio" on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from public.profiles where id = auth.uid()));
create policy "admin edita perfiles" on public.profiles for update
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

-- Jugadores: cada uno edita sus datos; el staff gestiona todos.
create policy "editar jugador propio" on public.players for update
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());
create policy "staff gestiona jugadores" on public.players for all using (is_staff()) with check (is_staff());

-- Inscripción a ligas: el jugador se anota o se baja; el staff gestiona.
create policy "anotarse" on public.league_members for insert with check (player_id = my_player_id() or is_staff());
create policy "bajarse" on public.league_members for delete using (player_id = my_player_id() or is_staff());

-- Escritura de ligas, fechas, rondas y partidas: solo staff (los jugadores usan las funciones).
create policy "staff ligas" on public.leagues for all using (is_staff()) with check (is_staff());
create policy "staff fechas" on public.events for all using (is_staff()) with check (is_staff());
create policy "staff inscriptos" on public.event_players for all using (is_staff()) with check (is_staff());
create policy "staff rondas" on public.rounds for all using (is_staff()) with check (is_staff());
create policy "staff partidas" on public.matches for all using (is_staff()) with check (is_staff());

-- Créditos: el jugador ve los suyos; solo el staff suma o descuenta.
create policy "ver mis creditos" on public.credit_transactions for select
  using (player_id = my_player_id() or is_staff());
create policy "staff creditos" on public.credit_transactions for insert
  with check (is_staff() and created_by = auth.uid());

grant execute on function public.report_result(uuid, text) to authenticated;
grant execute on function public.confirm_result(uuid, text) to authenticated;
grant execute on function public.check_in(uuid, text) to authenticated;

-- Tiempo real: emparejamientos y resultados se actualizan solos.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.matches, public.rounds, public.events;
  end if;
end $$;
