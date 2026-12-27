-- Optional DRAFT: no model call or billable integration is activated here.
begin;
create table if not exists public.poykee_concierge_ai_usage (
  day_utc date primary key,
  calls integer not null check(calls between 1 and 20)
);
alter table public.poykee_concierge_ai_usage enable row level security;
revoke all on public.poykee_concierge_ai_usage from public,anon,authenticated,service_role;
grant select,insert,update on public.poykee_concierge_ai_usage to service_role;
create or replace function public.poykee_reserve_concierge_ai_call(p_daily_limit integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare granted integer; utc_day date:=(now() at time zone 'UTC')::date;
begin
  if p_daily_limit is null or p_daily_limit not between 1 and 20 then return false; end if;
  insert into public.poykee_concierge_ai_usage(day_utc,calls) values(utc_day,1)
  on conflict(day_utc) do update set calls=public.poykee_concierge_ai_usage.calls+1
  where public.poykee_concierge_ai_usage.calls<p_daily_limit
  returning calls into granted;
  return granted is not null;
end $$;
revoke all on function public.poykee_reserve_concierge_ai_call(integer) from public,anon,authenticated;
grant execute on function public.poykee_reserve_concierge_ai_call(integer) to service_role;
commit;
