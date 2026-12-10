alter table products
  add column if not exists brand text,
  add column if not exists model text,
  add column if not exists category_group text,
  add column if not exists category_sub text,
  add column if not exists image_url text;

create table if not exists query_aliases(
  query_key text primary key,
  product_id uuid references products(id) on delete cascade,
  created_at timestamptz default now());

create table if not exists new_search_log(
  id bigserial primary key,
  ip_hash text not null,
  created_at timestamptz default now());
create index if not exists new_search_log_ip on new_search_log(ip_hash, created_at);

alter table query_aliases enable row level security;
alter table new_search_log enable row level security;

-- produtos de teste antigos nao tem marca/modelo/categoria: apague-os
delete from products;
