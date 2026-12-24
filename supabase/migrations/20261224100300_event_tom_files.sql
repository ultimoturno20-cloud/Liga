-- Posiciones que mandó TOM en el último archivo de cada fecha, para compararlas con la tabla
-- de la web antes de cerrar. Se guardan por Player ID, así siguen valiendo si se unen jugadores.
-- Solo las ve y las escribe el organizador (y la subida automática, con la clave del servidor).

create table public.event_tom_files (
  event_id uuid primary key references public.events (id) on delete cascade,
  received_at timestamptz not null default now(),
  -- [{pokemonId, place, division}]; vacío si el torneo todavía no se finalizó en TOM.
  standings jsonb not null default '[]' check (jsonb_typeof(standings) = 'array')
);

alter table public.event_tom_files enable row level security;
create policy "staff posiciones de tom" on public.event_tom_files for all to authenticated
  using (is_staff()) with check (is_staff());

revoke all on public.event_tom_files from anon;
grant select, insert, update, delete on public.event_tom_files to authenticated, service_role;
