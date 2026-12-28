-- DRAFT ONLY — do not run until physical stock, checkout and Merchant policy
-- validation. The public feed is separately feature-flagged and off by default.
begin;
create table if not exists public.poykee_merchant_approvals (
  product_id uuid primary key references public.products(id) on delete cascade,
  fingerprint text not null check (fingerprint ~ '^[a-f0-9]{64}$'),
  condition text not null check (condition in ('used','new','refurbished')),
  identifiers_absent boolean not null check (identifiers_absent),
  approved_by uuid not null,
  approved_at timestamptz not null default now()
);
alter table public.poykee_merchant_approvals enable row level security;
revoke all on table public.poykee_merchant_approvals from public, anon, authenticated;
grant select, insert, update, delete on table public.poykee_merchant_approvals to service_role;
commit;
