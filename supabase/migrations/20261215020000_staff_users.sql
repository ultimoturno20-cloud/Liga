-- Panel → Usuarios: el staff ve todas las cuentas y jugadores con su info y su saldo de créditos.
-- El email y el último ingreso viven en auth.users, que no se puede leer desde el cliente,
-- así que se exponen con una función que primero valida que quien llama sea del staff.
-- Incluye también los jugadores sin cuenta (por ejemplo, importados de TOM): email y rol quedan vacíos.

create or replace function public.staff_users()
returns table (
  player_id uuid,
  profile_id uuid,
  display_name text,
  email text,
  role text,
  registered_at timestamptz,
  last_sign_in_at timestamptz,
  birth_date date,
  pokemon_id text,
  tcg_live_user text,
  founder boolean,
  balance int,
  events_played int,
  last_event_at timestamptz
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Solo el organizador puede ver los usuarios'; end if;
  return query
    select pl.id, pr.id, coalesce(pl.display_name, pr.display_name), u.email::text, pr.role,
           coalesce(u.created_at, pr.created_at, pl.created_at), u.last_sign_in_at, pr.birth_date,
           pl.pokemon_id, pl.tcg_live_user, coalesce(pl.founder, false),
           coalesce((select sum(ct.amount) from credit_transactions ct where ct.player_id = pl.id), 0)::int,
           (select count(*) from event_players ep
             where ep.player_id = pl.id and (ep.checked_in or ep.final_rank is not null))::int,
           (select max(e.starts_at) from event_players ep join events e on e.id = ep.event_id
             where ep.player_id = pl.id and (ep.checked_in or ep.final_rank is not null))
      from players pl
      full join profiles pr on pr.id = pl.profile_id
      left join auth.users u on u.id = pr.id;
end $$;

revoke execute on function public.staff_users() from public, anon;
grant execute on function public.staff_users() to authenticated;
