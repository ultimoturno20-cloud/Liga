-- Suscripciones a avisos en el celular (Web Push).
-- Cada usuario maneja las suyas; el staff las lee para mandar el aviso de cada ronda.

create table public.push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%'),
  profile_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index push_subscriptions_profile_idx on public.push_subscriptions (profile_id);

alter table public.push_subscriptions enable row level security;

create policy "ver mis avisos" on public.push_subscriptions for select to authenticated
  using (profile_id = auth.uid() or is_staff());
create policy "activar avisos" on public.push_subscriptions for insert to authenticated
  with check (profile_id = auth.uid());
create policy "actualizar mis avisos" on public.push_subscriptions for update to authenticated
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());
create policy "desactivar avisos" on public.push_subscriptions for delete to authenticated
  using (profile_id = auth.uid() or is_staff());
