-- El Player ID deja de ser público.
--
-- Con el Player ID alcanza para quedarse con el historial de un jugador sin cuenta, así que no
-- puede leerse con la clave pública de la web. La tabla players sigue visible, sin esa columna.
-- El staff lo lee con staff_users() y cada jugador lee el suyo con my_pokemon_id().
--
-- Aplicarla DESPUÉS de publicar el código de este cambio: la versión anterior de la web lee la columna
-- desde Editar perfil y desde la importación de TOM.
-- Si más adelante se agrega una columna pública a players, hay que darle su propio grant select.

create or replace function public.my_pokemon_id() returns text
language sql stable security definer set search_path = public as $$
  select pokemon_id from players where profile_id = auth.uid();
$$;
revoke execute on function public.my_pokemon_id() from public, anon;
grant execute on function public.my_pokemon_id() to authenticated;

revoke select on public.players from anon, authenticated;
grant select (id, profile_id, display_name, tcg_live_user, created_at, founder, avatar_path, title, motto)
  on public.players to anon, authenticated;
