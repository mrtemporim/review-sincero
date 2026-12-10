create table if not exists public.reclame_aqui_brand_cache (
  brand_key text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists idx_ra_brand_cache_expires
  on public.reclame_aqui_brand_cache (expires_at);