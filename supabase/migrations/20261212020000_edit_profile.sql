-- Edición del perfil por el propio jugador: nombre, Player ID, usuario de TCG Live y fecha de nacimiento.
-- La fecha de nacimiento va en profiles (solo la ven el dueño y el staff), no en players (público).

alter table public.profiles add column birth_date date
  check (birth_date is null or birth_date between date '1900-01-01' and current_date);

-- Si el Player ID que carga ya existe como jugador sin cuenta (por ejemplo, importado de TOM),
-- se vincula ese jugador a la cuenta y se le pasa el historial que tuviera el jugador actual.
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
    select * into other from players where pokemon_id = v_pid and id is distinct from mine.id;
    if found then
      if other.profile_id is not null then
        raise exception 'Ese Player ID ya está vinculado a otra cuenta. Hablá con el organizador.';
      end if;
      if mine.id is not null then
        -- Pasar el historial del jugador actual al jugador existente, sin duplicar inscripciones.
        update event_players ep set player_id = other.id
         where ep.player_id = mine.id
           and not exists (select 1 from event_players x where x.event_id = ep.event_id and x.player_id = other.id);
        update league_members lm set player_id = other.id
         where lm.player_id = mine.id
           and not exists (select 1 from league_members x where x.league_id = lm.league_id and x.player_id = other.id);
        update decklists d set player_id = other.id
         where d.player_id = mine.id
           and not exists (select 1 from decklists x where x.event_id = d.event_id and x.player_id = other.id);
        update matches set player1_id = other.id where player1_id = mine.id;
        update matches set player2_id = other.id where player2_id = mine.id;
        update credit_transactions set player_id = other.id where player_id = mine.id;
        delete from players where id = mine.id;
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
