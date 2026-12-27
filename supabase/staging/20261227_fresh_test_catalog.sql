-- STAGING ONLY. Run in a freshly created, dedicated Supabase project named
-- poykee-phase7-staging after verifying its project reference differs from
-- production. This is a synthetic catalog schema, NOT a production migration.
-- Never copy real stock, customer details, payment data or credentials here.
begin;
do $guard$
begin
  if to_regclass('public.products') is not null
    or exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
              where n.nspname='public' and left(c.relname,7)='poykee_')
    or to_regclass('auth.users') is null
    or exists(select 1 from auth.users)
  then
    raise exception 'Refusing bootstrap: expected a fresh isolated Supabase project with no products, Poykee tables or auth users';
  end if;
end $guard$;
create table public.products (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,100}$'),
  slug text not null unique,
  title text not null,
  description text,
  price numeric(12,2) not null default 0 check (price>=0),
  image_url text,
  category text,
  inventory integer not null default 0 check (inventory>=0),
  published boolean not null default false,
  sku text,
  created_at timestamptz not null default now()
);
alter table public.products enable row level security;
revoke all on public.products from public, anon, authenticated, service_role;
grant select,insert,update,delete on public.products to service_role;
-- Catalog reads and admin writes go through the application's service client.
-- No records or real identities are inserted by this bootstrap.
commit;
