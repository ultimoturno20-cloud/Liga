-- Códigos de la PC del local: permiten que el programita suba el .tdf de TOM sin una cuenta.
-- Solo se guarda el hash SHA-256 del código; el código en claro se muestra una sola vez.

create table public.store_tokens (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(label) between 1 and 60),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

alter table public.store_tokens enable row level security;

create policy "staff ve codigos" on public.store_tokens for select to authenticated using (is_staff());
create policy "staff crea codigos" on public.store_tokens for insert to authenticated with check (is_staff());
create policy "staff revoca codigos" on public.store_tokens for update to authenticated using (is_staff()) with check (is_staff());
