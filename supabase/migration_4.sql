create table if not exists reclame_aqui_cache (
  product_id uuid primary key references products(id) on delete cascade,
  themes jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null
);

alter table reclame_aqui_cache enable row level security;
-- Leitura/escrita apenas via service key (server-side)