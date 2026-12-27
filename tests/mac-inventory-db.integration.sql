\set ON_ERROR_STOP on
do $$begin
  if current_database() not like 'poykee_mac_test_%' or to_regnamespace('auth') is not null then raise exception 'Refuse non-disposable database';end if;
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls;end if;
end$$;
create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users values('11111111-1111-4111-8111-111111111111');
create table public.products(id uuid primary key,title text,price numeric,published boolean,inventory integer,sku text);
create table public.product_metadata(product_id uuid primary key references public.products(id),storage_reference text,storage_country text);
create table public.marketplace_listings(id uuid primary key default gen_random_uuid(),product_id uuid,provider text,account_id text,listing_id text,status text,quantity integer);
grant select,insert,update on public.products,public.product_metadata,public.marketplace_listings to service_role;
insert into public.products values('22222222-2222-4222-8222-222222222222','Synthetic work',250,true,1,'LEGACY-SKU');
insert into public.product_metadata values('22222222-2222-4222-8222-222222222222','LEGACY-SKU',null);
\ir ../supabase/drafts/20261227_verified_stock_and_match_review.sql
\ir ../supabase/drafts/20261227_mac_inventory_import.sql
\ir ../supabase/drafts/20261227_bank_configuration_only.sql
\ir ../supabase/drafts/20261227_concierge_ai_quota.sql
do $$begin
  if has_table_privilege('authenticated','public.poykee_verified_stock','SELECT') or
     has_table_privilege('anon','public.poykee_stock_import_events','SELECT') or
     has_table_privilege('authenticated','public.poykee_bank_accounts','SELECT') or
     has_function_privilege('anon','public.poykee_apply_mac_inventory(text,uuid,timestamptz,jsonb)','EXECUTE') or
     has_function_privilege('authenticated','public.poykee_save_bank_account(uuid,text,text,integer,jsonb,boolean)','EXECUTE') or
     has_function_privilege('authenticated','public.poykee_reserve_concierge_ai_call(integer)','EXECUTE') then raise exception 'Unexpected public access'; end if;
end$$;
set role service_role;
do $$
declare
  admin uuid:='11111111-1111-4111-8111-111111111111';
  pid text:='22222222-2222-4222-8222-222222222222';
  s jsonb; ch jsonb; prev jsonb; n integer; fail boolean; r jsonb;
  t1 timestamptz:=now()-interval '2 hours';t2 timestamptz:=now()-interval '1 hour';
begin
  s:=jsonb_build_object('productId',pid,'sourceReference','IL-FIX','location','IL','status','unverified','physicalCheckedAt',null,'physicalProof','','identityProof','Synthetic matched photo','photoPath','ISRAEL/A/1.jpg','storagePath','ISRAEL/A','observations',jsonb_build_array(jsonb_build_object('channel','etsy','listingId','1234567890','proof','Synthetic match','priceMinor',12000,'currency','USD')));
  ch:=jsonb_build_object('ref','IL-FIX','action','new','sourceUpdatedAt',t1,'snapshot',s,'prior',null,'issues',jsonb_build_array());
  n:=public.poykee_apply_mac_inventory(repeat('a',64),admin,t1,jsonb_build_array(ch));
  if n<>1 or (select status from public.poykee_verified_stock where stock_ref='IL-FIX')<>'unverified' then raise exception 'Initial import failed';end if;
  if (select price from public.products where id::text=pid)<>250 or (select count(*) from public.marketplace_listings)<>0 then raise exception 'Shop changed';end if;
  select to_jsonb(x) into prev from public.poykee_verified_stock x where stock_ref='IL-FIX';
  s:=s||jsonb_build_object('status','available','physicalCheckedAt',t2,'physicalProof','Synthetic confirmed inspection');
  ch:=ch||jsonb_build_object('action','update','sourceUpdatedAt',t2,'snapshot',s,'prior',prev);
  n:=public.poykee_apply_mac_inventory(repeat('b',64),admin,t2,jsonb_build_array(ch));
  if n<>1 or (select count(*) from public.poykee_stock_import_events)<>2 or (select status from public.poykee_verified_stock where stock_ref='IL-FIX')<>'available' then raise exception 'Incremental update failed';end if;
  fail:=false;begin
    perform public.poykee_apply_mac_inventory(repeat('c',64),admin,t2,jsonb_build_array(ch));
    exception when others then fail:=true;
  end;if not fail then raise exception 'Stale preview accepted';end if;
  fail:=false;begin
    perform public.poykee_apply_mac_inventory(repeat('d',64),admin,t2,jsonb_build_array(ch||jsonb_build_object('ref','IL-DUPE','action','new','prior',null)));
    exception when others then fail:=true;
  end;if not fail then raise exception 'Duplicate physical identity accepted';end if;
  if (select count(*) from public.poykee_stock_import_events)<>2 then raise exception 'Partial event committed';end if;
  r:=public.poykee_save_bank_account(admin,'USD','US',0,'{"beneficiary":"Synthetic merchant","bank":"Synthetic receiving bank","account":"TEST00001234","swift":"","routing":"000000000"}',false);
  if r->>'code'<>'ok' or (select enabled from public.poykee_bank_accounts where currency='USD') then raise exception 'Private bank save failed';end if;
  r:=public.poykee_save_bank_account(admin,'USD','US',0,'{"beneficiary":"Synthetic merchant","bank":"Synthetic receiving bank","account":"TEST00005678","swift":"","routing":"000000000"}',false);
  if r->>'code'<>'conflict' then raise exception 'Bank overwrite accepted';end if;
  if public.poykee_reserve_concierge_ai_call(1) is not true or public.poykee_reserve_concierge_ai_call(1) is not false then raise exception 'AI daily cap broken';end if;
end$$;
reset role;
