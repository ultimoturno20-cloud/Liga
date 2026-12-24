-- Créditos por puesto propios de cada fecha.
-- null = la fecha usa los de la liga (leagues.credit_prizes), como hasta ahora. Una lista en cero = sin créditos.
alter table public.events
  add column credit_prizes int[]
    check (credit_prizes is null or (cardinality(credit_prizes) <= 64 and 0 <= all (credit_prizes) and array_position(credit_prizes, null) is null));
