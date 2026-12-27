-- DRAFT ONLY. No tables or actual stock changed. Review and test in staging.
begin;
create table if not exists public.poykee_verified_stock (
  stock_ref text primary key check (stock_ref ~ '^[A-Z0-9_-]{1,100}$'),
  product_id text unique check (product_id is null or product_id ~ '^[A-Za-z0-9_-]{1,100}$'),
  location text not null check (location in ('FR','IL')),
  status text not null check (status in ('available','reserved','sold','unverified')),
  checked_at timestamptz not null,
  first_verified_at timestamptz,
  catalog_linked_at timestamptz,
  evidence_ref text not null default '' check (char_length(evidence_ref)<=300),
  check (first_verified_at is null or first_verified_at<=checked_at),
  check ((product_id is null and catalog_linked_at is null) or (product_id is not null and catalog_linked_at is not null)),
  check (status<>'available' or (first_verified_at is not null and char_length(trim(evidence_ref))>0))
);
-- Internal human review ledger only. It does not represent consent or a sent message.
create table if not exists public.poykee_trade_match_reviews (
  owner_id uuid not null references auth.users(id) on delete cascade,
  stock_ref text not null references public.poykee_verified_stock(stock_ref),
  reviewed_by uuid not null references auth.users(id),
  reviewed_at timestamptz not null default now(),
  primary key(owner_id,stock_ref)
);
alter table public.poykee_verified_stock enable row level security;
alter table public.poykee_trade_match_reviews enable row level security;
revoke all on public.poykee_verified_stock,public.poykee_trade_match_reviews from public,anon,authenticated,service_role;
-- No automatic stock import/write path in the application. A later reviewed
-- registry synchronization will configure the appropriate write permissions.
grant select on public.poykee_verified_stock to service_role;
grant select,insert,update on public.poykee_trade_match_reviews to service_role;
commit;
