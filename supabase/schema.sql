create table products(
 id uuid primary key default gen_random_uuid(),
 slug text unique not null, name text not null, query_key text unique not null,
 request_count int not null default 1, created_at timestamptz default now());

create table search_jobs(
 id uuid primary key default gen_random_uuid(),
 product_id uuid references products(id) on delete cascade,
 status text not null default 'pending' check (status in ('pending','running','done','failed')),
 attempts int not null default 0, error text, created_at timestamptz default now(), finished_at timestamptz);
create index on search_jobs(status, created_at);

create table analyses(
 id uuid primary key default gen_random_uuid(),
 product_id uuid unique references products(id) on delete cascade,
 summary_json jsonb not null, model text, generated_at timestamptz default now(),
 expires_at timestamptz not null);

create table quota_usage(day date primary key, search_calls int not null default 0);

create table affiliate_clicks(
 id bigserial primary key, product_id uuid references products(id) on delete set null,
 store text, created_at timestamptz default now());

create table takedown_requests(
 id bigserial primary key, url text, email text, reason text,
 status text default 'open', created_at timestamptz default now());

create table job_emails(job_id uuid references search_jobs(id) on delete cascade, email text);

create or replace function bump_search_quota(lim int) returns boolean language plpgsql as $$
declare c int;
begin
 insert into quota_usage(day,search_calls) values (current_date,0) on conflict do nothing;
 update quota_usage set search_calls=search_calls+1 where day=current_date and search_calls<lim returning search_calls into c;
 return c is not null;
end $$;

alter table products enable row level security;
alter table analyses enable row level security;
alter table search_jobs enable row level security;
alter table quota_usage enable row level security;
alter table affiliate_clicks enable row level security;
alter table takedown_requests enable row level security;
alter table job_emails enable row level security;
create policy "leitura publica produtos" on products for select using (true);
create policy "leitura publica analises validas" on analyses for select using (expires_at > now());
-- escrita apenas via service key (server-side)
