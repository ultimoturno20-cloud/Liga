-- Título que el jugador muestra debajo de su nombre (ej. "Domador de dragones").
-- Se guarda el id; el texto y qué insignia lo desbloquea viven en src/lib/titles.ts.
alter table public.players
  add column title text check (title is null or title ~ '^[a-z0-9-]{1,40}$');

-- El título lo cambia el servidor después de validar las insignias (o el staff); no el jugador directo.
create or replace function public.guard_player_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_staff() or auth.role() = 'service_role' then return new; end if;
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
