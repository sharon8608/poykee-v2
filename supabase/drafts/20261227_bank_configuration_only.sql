-- Independent private bank configuration. No orders, negotiations, money
-- transfers or checkout activation. No account details are inserted here.
-- Only the backend service role can call these invoker functions; the server
-- verifies a confirmed administrator, and updated_by references auth.users.
begin;
create table public.poykee_bank_accounts (
  currency text primary key check(currency in ('USD','EUR')),
  country text not null check(country~'^[A-Z]{2}$'),
  enabled boolean not null default false,
  details jsonb not null,
  revision integer not null check(revision>0),
  updated_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now()
);
alter table public.poykee_bank_accounts enable row level security;
revoke all on public.poykee_bank_accounts from public,anon,authenticated,service_role;
grant select,insert,update on public.poykee_bank_accounts to service_role;

create function public.poykee_valid_bank_details(d jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
begin
  if d is null or jsonb_typeof(d)<>'object' then return false; end if;
  return (d ?& array['beneficiary','bank','account','swift','routing'])
    and not exists(select 1 from jsonb_object_keys(d) k where k not in ('beneficiary','bank','account','swift','routing','network','account_type'))
    and not exists(select 1 from jsonb_each(d) e where jsonb_typeof(e.value)<>'string'
      or char_length(e.value#>>'{}')>120 or (e.value#>>'{}')~'[[:cntrl:]]')
    and coalesce(trim(d->>'beneficiary'),'')<>'' and coalesce(trim(d->>'bank'),'')<>''
    and coalesce(d->>'account','')~'^[A-Za-z0-9 -]{4,60}$'
    and char_length(regexp_replace(coalesce(d->>'account',''),'[ -]','','g'))>=4
    and (d->>'swift'='' or d->>'swift'~'^[A-Z0-9]{8}([A-Z0-9]{3})?$')
    and char_length(d->>'routing')<=60
    and (trim(d->>'swift')<>'' or trim(d->>'routing')<>'' or d->>'network'='SEPA')
    and (not (d ? 'network') or d->>'network' in ('ACH','SEPA','SWIFT','Other'))
    and (not (d ? 'account_type') or d->>'account_type' in ('Checking','Savings','Other'))
    and (d->>'network' is distinct from 'ACH' or d->>'routing'~'^[0-9]{9}$')
    and (d->>'network' is distinct from 'SWIFT' or trim(d->>'swift')<>'')
    and (d->>'network' is distinct from 'SEPA' or upper(replace(d->>'account',' ',''))~'^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$');
end; $$;
alter table public.poykee_bank_accounts add check(public.poykee_valid_bank_details(details));

-- The application's verified administrator is the only permitted caller of
-- these service-only functions. Version checks prevent silent overwrites.
create function public.poykee_save_bank_account(p_admin uuid,p_currency text,p_country text,p_revision integer,p_details jsonb,p_enabled boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare current_revision integer;
begin
  if p_admin is null then return jsonb_build_object('code','forbidden'); end if;
  if p_currency is null or p_currency not in ('USD','EUR') or p_country is null or p_country!~'^[A-Z]{2}$'
    or p_revision is null or p_revision not between 0 and 1000000 or p_enabled is null
    or public.poykee_valid_bank_details(p_details) is not true then return jsonb_build_object('code','invalid'); end if;
  perform pg_advisory_xact_lock(hashtextextended('poykee-bank-'||p_currency,7719));
  select revision into current_revision from public.poykee_bank_accounts where currency=p_currency for update;
  if coalesce(current_revision,0)<>p_revision then return jsonb_build_object('code','conflict'); end if;
  insert into public.poykee_bank_accounts(currency,country,details,enabled,revision,updated_by)
    values(p_currency,p_country,p_details,p_enabled,p_revision+1,p_admin)
    on conflict(currency) do update set country=excluded.country,details=excluded.details,enabled=excluded.enabled,
      revision=excluded.revision,updated_by=excluded.updated_by,updated_at=now();
  return jsonb_build_object('code','ok');
end; $$;
create function public.poykee_disable_bank_account(p_admin uuid,p_currency text,p_revision integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
  if p_admin is null then return jsonb_build_object('code','forbidden'); end if;
  if p_currency is null or p_currency not in ('USD','EUR') or p_revision is null or p_revision<1 then return jsonb_build_object('code','invalid'); end if;
  perform pg_advisory_xact_lock(hashtextextended('poykee-bank-'||p_currency,7719));
  update public.poykee_bank_accounts set enabled=false,revision=revision+1,updated_by=p_admin,updated_at=now()
    where currency=p_currency and revision=p_revision;
  if not found then return jsonb_build_object('code','conflict'); end if;
  return jsonb_build_object('code','ok');
end; $$;


revoke all on function public.poykee_valid_bank_details(jsonb),
  public.poykee_save_bank_account(uuid,text,text,integer,jsonb,boolean),
  public.poykee_disable_bank_account(uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.poykee_valid_bank_details(jsonb),
  public.poykee_save_bank_account(uuid,text,text,integer,jsonb,boolean),
  public.poykee_disable_bank_account(uuid,text,integer) to service_role;
commit;
