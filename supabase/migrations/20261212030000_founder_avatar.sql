-- Medalla de Fundador (también asignable a mano por el staff) y avatar del jugador.

alter table public.players
  add column founder boolean not null default false,
  -- Ruta dentro del bucket "avatars": <id de la cuenta>/<archivo>.
  add column avatar_path text check (avatar_path is null or avatar_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$');

-- Un jugador puede editar su fila, pero no darse la medalla ni usar una carpeta ajena.
create or replace function public.guard_player_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_staff() then return new; end if;
  if new.founder is distinct from old.founder then
    raise exception 'Solo el organizador puede dar la medalla de Fundador';
  end if;
  if new.avatar_path is distinct from old.avatar_path
     and new.avatar_path is not null
     and split_part(new.avatar_path, '/', 1) <> auth.uid()::text then
    raise exception 'Avatar inválido';
  end if;
  return new;
end $$;
revoke execute on function public.guard_player_update() from public, anon, authenticated;

create trigger guard_player_update before update on public.players
  for each row execute function public.guard_player_update();

-- Bucket público de avatares: imágenes de hasta 1 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Cada usuario sube, cambia y borra solo dentro de su carpeta.
create policy "avatar ver propio" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatar subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatar cambiar" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatar borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
