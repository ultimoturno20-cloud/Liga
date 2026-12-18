-- Catálogo: separar productos sellados de cartas sueltas (singles).
alter table public.products
  add column if not exists kind text not null default 'sealed'
  check (kind in ('sealed', 'single'));

create index if not exists products_kind_idx on public.products (kind, sort);

-- La categoría ahora es una subdivisión dentro de cada tipo: ordenamos las que venían como "Sellado".
update public.products set category = case
    when name ilike 'ETB%' or name ilike '%Elite Trainer%' then 'Elite Trainer Box'
    when name ilike '%blister%' or name ilike '%sobre%' then 'Sobres y blisters'
    else 'Colecciones'
  end
  where category = 'Sellado';
alter table public.products alter column category set default 'Otros';
