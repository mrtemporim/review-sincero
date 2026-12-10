create or replace function bump_search_quota(lim int) returns boolean language plpgsql as $$
declare
  c int;
  v_day date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  insert into quota_usage(day, search_calls) values (v_day, 0) on conflict do nothing;
  update quota_usage
     set search_calls = search_calls + 1
   where day = v_day and search_calls < lim
   returning search_calls into c;
  return c is not null;
end $$;

create or replace function refund_search_quota() returns void language plpgsql as $$
declare
  v_day date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  update quota_usage
     set search_calls = greatest(search_calls - 1, 0)
   where day = v_day;
end $$;