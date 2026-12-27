-- DRAFT ONLY. Do not apply to production until the owner approves,
-- inventory and product-write policy are checked, and staging tests pass.
begin;
create table if not exists public.poykee_trade_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  client_request_key uuid not null,
  contact_email text not null check (char_length(contact_email) between 3 and 320),
  business text not null check (char_length(business) between 1 and 120),
  country text not null check (char_length(country) between 1 and 80),
  website text not null default '' check (char_length(website) <= 150),
  quantity integer not null check (quantity between 1 and 1000),
  currency text not null check (currency in ('USD','EUR')),
  budget_cents integer check (budget_cents between 1 and 100000000),
  interests text not null default '' check (char_length(interests) <= 500),
  notes text not null default '' check (char_length(notes) <= 500),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 12),
  status text not null default 'submitted' check (status in ('submitted','reviewing','closed')),
  created_at timestamptz not null default now(),
  unique(owner_id, client_request_key)
);
create index if not exists poykee_trade_owner_created on public.poykee_trade_requests(owner_id,created_at desc);

-- Internal quote drafts are NOT stored in rows returned to merchants.
create table if not exists public.poykee_trade_reviews (
  request_id uuid primary key references public.poykee_trade_requests(id) on delete cascade,
  internal_notes text not null default '' check (char_length(internal_notes) <= 2000),
  draft_amount_cents integer check (draft_amount_cents between 1 and 100000000),
  currency text not null check (currency in ('USD','EUR')),
  reviewed_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now()
);

-- Product IDs are text to avoid making assumptions about existing stock IDs.
-- No values initially, no inferred margins, no automatic sales.
create table if not exists public.poykee_trade_price_floors (
  product_id text primary key check (char_length(product_id) between 1 and 100),
  currency text not null check (currency in ('USD','EUR')),
  floor_cents integer not null check (floor_cents between 1 and 100000000),
  revised_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now()
);

-- Repeat sourcing preferences; deliberately no automatic notification job.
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
create index if not exists poykee_trade_saved_owner on public.poykee_trade_saved_searches(owner_id,created_at desc);

-- All four tables are deliberately server-only. No browser PostgREST access,
-- even for signed-in merchants. A verified-role DAL scopes every query.
alter table public.poykee_trade_requests enable row level security;
alter table public.poykee_trade_reviews enable row level security;
alter table public.poykee_trade_price_floors enable row level security;
alter table public.poykee_trade_saved_searches enable row level security;
revoke all on public.poykee_trade_requests,public.poykee_trade_reviews,public.poykee_trade_price_floors from public, anon, authenticated;
grant select, insert, update on public.poykee_trade_requests,public.poykee_trade_reviews,public.poykee_trade_price_floors to service_role;
revoke all on public.poykee_trade_saved_searches from public,anon,authenticated;
grant select,insert,delete on public.poykee_trade_saved_searches to service_role;
commit;

-- Separate hardening step, intentionally NOT executed by this draft:
-- Audit current public.products policies and integration users, then revoke
-- direct INSERT/UPDATE/DELETE grants from anon/authenticated (while retaining
-- catalog reads). Admin actions now use a role-checked server client. Review
-- scripts and other integrations first so no legitimate workflow is broken.
