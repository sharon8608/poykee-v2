-- Additive preparation only: no stock changes, no email sends, no imported consent.
begin;
create table if not exists public.poykee_trade_saved_searches (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 80),
  query text not null default '' check (char_length(query) <= 240),
  art_type text not null default '' check (art_type in ('','paintings','drawings','prints','photography')),
  max_usd_cents integer check (max_usd_cents between 1 and 100000000),
  created_at timestamptz not null default now(),
  unique(owner_id,label)
);
alter table public.poykee_trade_saved_searches enable row level security;
revoke all on table public.poykee_trade_saved_searches from public,anon,authenticated;
grant select,insert,delete on table public.poykee_trade_saved_searches to service_role;

create table if not exists public.poykee_customer_preferences (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email=lower(trim(email)) and char_length(email) between 3 and 320),
  first_name text not null default '' check (char_length(first_name)<=120),
  last_name text not null default '' check (char_length(last_name)<=120),
  country text not null default '' check (char_length(country)<=80),
  purchase_hints text[] not null default '{}' check(cardinality(purchase_hints)<=100),
  source_rows integer not null check (source_rows>0),
  needs_review boolean not null default false,
  -- Historical purchases never imply marketing consent.
  consent_status text not null default 'unknown' check(consent_status in ('unknown','declined','opted_in')),
  imported_at timestamptz not null default now()
);
create table if not exists public.poykee_alert_profiles (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  email text not null check(char_length(email) between 3 and 320),
  enabled boolean not null default false,
  locale text not null check(locale in ('fr','en')),
  consent_at timestamptz not null default now(),
  unsubscribe_token uuid unique not null default gen_random_uuid(),
  seen jsonb not null default '{}' check(jsonb_typeof(seen)='object'),
  last_checked_at timestamptz,
  updated_at timestamptz not null default now()
);
create table if not exists public.poykee_alert_deliveries (
  owner_id uuid not null references auth.users(id) on delete cascade,
  week_key text not null check(char_length(week_key)=10),
  work_ids text[] not null check(cardinality(work_ids) between 1 and 6),
  status text not null check(status in ('claimed','sent','failed_or_uncertain','cancelled')),
  provider_id text,
  created_at timestamptz not null default now(),
  primary key(owner_id,week_key)
);
create index if not exists poykee_alert_queue on public.poykee_alert_profiles(enabled,last_checked_at);
alter table public.poykee_customer_preferences enable row level security;
alter table public.poykee_alert_profiles enable row level security;
alter table public.poykee_alert_deliveries enable row level security;
revoke all on table public.poykee_customer_preferences,public.poykee_alert_profiles,public.poykee_alert_deliveries from public,anon,authenticated;
grant select,insert,update,delete on table public.poykee_customer_preferences,public.poykee_alert_profiles to service_role;
grant select,insert,update on table public.poykee_alert_deliveries to service_role;
commit;
