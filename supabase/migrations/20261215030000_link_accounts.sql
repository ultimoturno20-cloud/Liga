-- Vincular cuentas con jugadores sin cuenta (importados de TOM o cargados a mano).
--
-- 1. Al registrarse con un Player ID que ya existe sin cuenta, la cuenta toma ese jugador
--    (historial, créditos, mazos) y le pone el nombre y el usuario de TCG Live que cargó.
--    El Player ID se compara solo por sus números y sin ceros a la izquierda.
-- 2. Si el Player ID ya es de otra cuenta, la cuenta nueva igual queda con su jugador (sin Player ID)
--    en vez de quedar sin jugador; el organizador lo resuelve desde Panel → Usuarios.
-- 3. merge_players pasa todo el historial de un jugador a otro sin duplicar, incluidas
--    inscripciones, canjes y la tabla final de temporada, y conserva avatar, frase y título.
-- 4. staff_link_player: el organizador une a mano una cuenta con un jugador sin cuenta
--    (por ejemplo, si el jugador se registró sin Player ID o con uno mal escrito).

create or replace function public.norm_pid(p text) returns text
language sql immutable set search_path = public as $$
  select nullif(ltrim(regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g'), '0'), '');
$$;

-- El trigger que protege founder/título/avatar deja pasar la unión de jugadores.
create or replace function public.guard_player_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_staff() or auth.role() = 'service_role' or current_setting('app.merging_players', true) = 'on' then
    return new;
  end if;
  if new.founder is distinct from old.founder then
    raise exception 'Solo el organizador puede dar la medalla de Fundador';
  end if;
  if new.title is distinct from old.title then
    raise exception 'El título se elige desde Editar perfil';
  end if;
  if new.avatar_path is distinct from old.avatar_path
     and new.avatar_path is not null
     and split_part(new.avatar_path, '/', 1) <> auth.uid()::text then
    raise exception 'Avatar inválido';
  end if;
  return new;
end $$;
revoke execute on function public.guard_player_update() from public, anon, authenticated;

-- Pasa todo lo de p_from a p_into y borra p_from. Si los dos tienen algo de la misma fecha o liga,
-- queda lo de p_into. La cuenta, el avatar, la frase, el título y el Player ID se completan desde p_from
-- cuando p_into no los tiene.
create or replace function public.merge_players(p_from uuid, p_into uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  f players;
begin
  if p_from = p_into then return; end if;
  select * into f from players where id = p_from for update;
  if not found then raise exception 'Jugador inexistente'; end if;
  perform 1 from players where id = p_into for update;
  if not found then raise exception 'Jugador inexistente'; end if;

  update event_players ep set player_id = p_into
   where ep.player_id = p_from
     and not exists (select 1 from event_players x where x.event_id = ep.event_id and x.player_id = p_into);
  update event_registrations r set player_id = p_into
   where r.player_id = p_from
     and not exists (select 1 from event_registrations x where x.event_id = r.event_id and x.player_id = p_into);
  update league_members lm set player_id = p_into
   where lm.player_id = p_from
     and not exists (select 1 from league_members x where x.league_id = lm.league_id and x.player_id = p_into);
  update decklists d set player_id = p_into
   where d.player_id = p_from
     and not exists (select 1 from decklists x where x.event_id = d.event_id and x.player_id = p_into);
  update season_standings s set player_id = p_into
   where s.player_id = p_from
     and not exists (select 1 from season_standings x where x.league_id = s.league_id and x.player_id = p_into);
  update matches set player1_id = p_into where player1_id = p_from;
  update matches set player2_id = p_into where player2_id = p_from;
  update credit_transactions set player_id = p_into where player_id = p_from;
  update redemptions set player_id = p_into where player_id = p_from;

  delete from players where id = p_from;

  perform set_config('app.merging_players', 'on', true);
  update players p set
    profile_id = coalesce(p.profile_id, f.profile_id),
    pokemon_id = coalesce(p.pokemon_id, f.pokemon_id),
    tcg_live_user = coalesce(p.tcg_live_user, f.tcg_live_user),
    avatar_path = coalesce(p.avatar_path, f.avatar_path),
    motto = coalesce(p.motto, f.motto),
    title = coalesce(p.title, f.title),
    founder = p.founder or f.founder
   where p.id = p_into;
  perform set_config('app.merging_players', 'off', true);
end $$;
revoke execute on function public.merge_players(uuid, uuid) from public, anon, authenticated;

-- Alta de cuenta: perfil y jugador, vinculando al jugador sin cuenta que tenga el mismo Player ID.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_name text := coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
                          nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
                          split_part(new.email, '@', 1));
  v_live text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'tcg_live_user', '')), '');
  v_pid text := nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'pokemon_id', ''), '[^0-9]', '', 'g'), '');
  existing players;
begin
  insert into profiles (id, display_name) values (new.id, v_name);

  if v_pid is not null then
    select * into existing from players
     where norm_pid(pokemon_id) = norm_pid(v_pid)
     order by (profile_id is null) desc, created_at
     limit 1 for update;
  end if;

  if existing.id is not null and existing.profile_id is null then
    -- Jugador importado de TOM o cargado a mano: pasa a ser de esta cuenta, con su historial.
    update players set profile_id = new.id, display_name = v_name,
                       tcg_live_user = coalesce(v_live, tcg_live_user)
     where id = existing.id;
  else
    -- Player ID nuevo, o ya usado por otra cuenta (en ese caso queda sin Player ID).
    insert into players (profile_id, display_name, tcg_live_user, pokemon_id)
    values (new.id, v_name, v_live, case when existing.id is null then v_pid end);
  end if;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Editar perfil: misma lógica que antes, ahora con merge_players y Player ID normalizado.
create or replace function public.update_my_profile(
  p_name text, p_pokemon_id text, p_tcg_live text, p_birth date
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_pid text := nullif(regexp_replace(coalesce(p_pokemon_id, ''), '\s', '', 'g'), '');
  v_live text := nullif(btrim(coalesce(p_tcg_live, '')), '');
  mine players;
  other players;
begin
  if me is null then raise exception 'Tenés que iniciar sesión'; end if;
  if char_length(v_name) not between 2 and 40 then raise exception 'El nombre tiene que tener entre 2 y 40 letras'; end if;
  if v_pid is not null and v_pid !~ '^[0-9]{4,12}$' then raise exception 'El Player ID son solo números (entre 4 y 12)'; end if;
  if v_live is not null and char_length(v_live) > 40 then raise exception 'El usuario de TCG Live es muy largo'; end if;
  if p_birth is not null and (p_birth < date '1900-01-01' or p_birth > current_date) then
    raise exception 'La fecha de nacimiento no es válida';
  end if;

  select * into mine from players where profile_id = me;

  if v_pid is not null then
    select * into other from players
     where norm_pid(pokemon_id) = norm_pid(v_pid) and id is distinct from mine.id
     order by (profile_id is null) desc, created_at
     limit 1;
    if found then
      if other.profile_id is not null then
        raise exception 'Ese Player ID ya está vinculado a otra cuenta. Hablá con el organizador.';
      end if;
      v_pid := other.pokemon_id;  -- se conserva el Player ID tal como vino de TOM
      if mine.id is not null then
        perform merge_players(mine.id, other.id);
      end if;
      update players set profile_id = me where id = other.id;
      select * into mine from players where id = other.id;
    end if;
  end if;

  if mine.id is null then
    insert into players (profile_id, display_name) values (me, v_name) returning * into mine;
  end if;

  update players set display_name = v_name, pokemon_id = v_pid, tcg_live_user = v_live where id = mine.id;
  update profiles set display_name = v_name, birth_date = p_birth where id = me;
  return mine.id;
end $$;
revoke execute on function public.update_my_profile(text, text, text, date) from public, anon;
grant execute on function public.update_my_profile(text, text, text, date) to authenticated;

-- Panel → Usuarios: unir una cuenta con un jugador sin cuenta. Queda el jugador sin cuenta
-- (con su historial de TOM), ahora con la cuenta, el nombre y lo que tuviera el jugador de la cuenta.
-- Si los dos tienen Player ID distinto, queda el del jugador sin cuenta (el que vino de TOM).
create or replace function public.staff_link_player(p_account_player uuid, p_unlinked uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  a players;
  u players;
begin
  if not is_staff() then raise exception 'Solo el organizador puede unir jugadores'; end if;
  select * into a from players where id = p_account_player;
  if not found or a.profile_id is null then raise exception 'Elegí un jugador con cuenta'; end if;
  select * into u from players where id = p_unlinked;
  if not found then raise exception 'Ese jugador no existe'; end if;
  if u.profile_id is not null then raise exception 'Ese jugador ya tiene cuenta'; end if;
  perform merge_players(a.id, u.id);
  update players set display_name = a.display_name where id = u.id;
  return u.id;
end $$;
revoke execute on function public.staff_link_player(uuid, uuid) from public, anon;
grant execute on function public.staff_link_player(uuid, uuid) to authenticated;
