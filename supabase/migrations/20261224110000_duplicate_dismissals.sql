-- Panel → Usuarios: sugerencias de cuentas que parecen ser del mismo jugador.
-- Las coincidencias se calculan en la web (src/lib/duplicates.ts); acá solo se guardan las que
-- el organizador descartó, para no volver a mostrarlas. Unir sigue siendo staff_link_player.
-- Si uno de los dos jugadores se borra o se une, el descarte se borra solo.

create table public.duplicate_dismissals (
  account_player_id uuid not null references public.players (id) on delete cascade,
  unlinked_player_id uuid not null references public.players (id) on delete cascade,
  dismissed_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (account_player_id, unlinked_player_id)
);
create index duplicate_dismissals_unlinked_idx on public.duplicate_dismissals (unlinked_player_id);

alter table public.duplicate_dismissals enable row level security;
create policy "staff descartes" on public.duplicate_dismissals for all to authenticated
  using (is_staff()) with check (is_staff());
revoke all on public.duplicate_dismissals from public, anon, authenticated;
grant select, insert, delete on public.duplicate_dismissals to authenticated;
