-- Run ONLY against a new empty disposable LOCAL PostgreSQL database named
-- poykee_negotiation_test_<suffix>. This is a synthetic integration test,
-- not a migration or real Supabase connection.
\set ON_ERROR_STOP on
do $guard$ begin
  if current_database() not like 'poykee_negotiation_test_%' or to_regnamespace('auth') is not null
     or to_regclass('public.products') is not null then
    raise exception 'Refusing to run outside a fresh disposable negotiation test database';
  end if;
end $guard$;
do $roles$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
end $roles$;
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);
create table public.products(id text primary key,published boolean,inventory integer,price numeric,image_url text);
\ir ../supabase/drafts/20261227_trade_portal.sql
\ir ../supabase/drafts/20261227_verified_stock_and_match_review.sql
\ir ../supabase/drafts/20261227_negotiation.sql
begin;
insert into auth.users values
 ('11111111-1111-4111-8111-111111111111','admin@example.invalid',now(),'{}'),
 ('22222222-2222-4222-8222-222222222222','trade@example.invalid',now(),'{"poykee_role":"trade","poykee_trade_active":true}'),
 ('33333333-3333-4333-8333-333333333333','retail@example.invalid',now(),'{"poykee_role":"buyer","poykee_buyer_active":true}'),
 ('44444444-4444-4444-8444-444444444444','unapproved@example.invalid',now(),'{}'),
 ('55555555-5555-4555-8555-555555555555','trade2@example.invalid',now(),'{"poykee_role":"trade","poykee_trade_active":true}');
insert into public.products values
 ('work-a',true,1,300,'https://i.ebayimg.com/example-a.jpg'),
 ('work-b',true,1,300,'https://i.ebayimg.com/example-b.jpg'),
 ('work-c',true,1,400,'https://i.ebayimg.com/example-c.jpg'),
 ('work-d',true,1,150,'https://i.ebayimg.com/example-d.jpg');
insert into public.poykee_verified_stock(stock_ref,product_id,location,status,checked_at,first_verified_at,catalog_linked_at,evidence_ref) values
 ('FR-A','work-a','FR','available',now(),now(),now(),'fixture photo'),
 ('IL-B','work-b','IL','available',now(),now(),now(),'fixture photo'),
 ('FR-C','work-c','FR','available',now(),now(),now(),'fixture photo'),
 ('IL-D','work-d','IL','available',now()-interval '2 days',now()-interval '2 days',now(),'fixture photo');
insert into public.poykee_trade_price_floors(product_id,currency,floor_cents,revised_by) values
 ('work-a','USD',18000,'11111111-1111-4111-8111-111111111111'),
 ('work-b','USD',18000,'11111111-1111-4111-8111-111111111111'),
 ('work-c','EUR',15000,'11111111-1111-4111-8111-111111111111'),
 ('work-d','USD',10000,'11111111-1111-4111-8111-111111111111');
insert into public.poykee_negotiation_policies(profile,enabled,auto_quote,single_bps,lot_bps,updated_by) values
 ('trade',true,true,array[500,1000],array[1000,2000,3000],'11111111-1111-4111-8111-111111111111'),
 ('retail',true,false,array[500,1000],array[500,1000],'11111111-1111-4111-8111-111111111111');

do $tests$
declare
  a uuid:='22222222-2222-4222-8222-222222222222'; b uuid:='33333333-3333-4333-8333-333333333333';
  c uuid:='55555555-5555-4555-8555-555555555555'; unapproved uuid:='44444444-4444-4444-8444-444444444444';
  admin uuid:='11111111-1111-4111-8111-111111111111';
  result jsonb; deal uuid; other uuid; first_key uuid:=gen_random_uuid();
  n public.poykee_negotiations%rowtype;
begin
  if has_function_privilege('anon','public.poykee_submit_negotiation(uuid,uuid,uuid,integer,text[],text,integer,boolean,boolean)','EXECUTE')
    or has_function_privilege('authenticated','public.poykee_review_negotiation(uuid,uuid,integer,text,integer)','EXECUTE')
    or has_table_privilege('authenticated','public.poykee_negotiations','SELECT')
    or has_table_privilege('authenticated','public.poykee_trade_price_floors','SELECT')
    or has_table_privilege('service_role','public.poykee_negotiations','UPDATE')
    then raise exception 'Incorrect permissions'; end if;
  result:=public.poykee_submit_negotiation(unapproved,gen_random_uuid(),null,0,array['work-a'],'USD',10000,true,true);
  if result->>'code' is distinct from 'forbidden' then raise exception 'Unapproved account accepted'; end if;
  result:=public.poykee_submit_negotiation(a,first_key,null,0,array['work-b','work-a'],'USD',30000,true,true);
  if result->>'code' is distinct from 'ok' then raise exception 'First offer failed: %',result; end if;
  deal:=(result->>'id')::uuid;
  if (select counter_cents from public.poykee_negotiation_turns where session_id=deal and sequence=1)<>54000
    then raise exception 'Incorrect first counter'; end if;
  result:=public.poykee_submit_negotiation(a,first_key,null,0,array['work-a','work-b'],'USD',30000,true,true);
  if result->>'id' is distinct from deal::text or (select count(*) from public.poykee_negotiation_turns where session_id=deal)<>1 then raise exception 'Replay mutated state'; end if;
  result:=public.poykee_submit_negotiation(a,first_key,null,0,array['work-a','work-b'],'USD',31000,true,true);
  if result->>'code' is distinct from 'conflict' then raise exception 'Changed replay accepted'; end if;
  result:=public.poykee_submit_negotiation(b,gen_random_uuid(),deal,1,array['work-a','work-b'],'USD',40000,true,true);
  if result->>'code' is distinct from 'not_found' then raise exception 'Cross-owner offer permitted'; end if;
  result:=public.poykee_submit_negotiation(a,gen_random_uuid(),deal,1,array['work-a','work-b'],'USD',30000,true,true);
  if result->>'code' is distinct from 'increase_offer' then raise exception 'Non-increasing offer advanced ladder'; end if;
  result:=public.poykee_submit_negotiation(a,gen_random_uuid(),deal,1,array['work-a','work-b'],'USD',40000,true,true);
  if result->>'code' is distinct from 'ok' or (select counter_cents from public.poykee_negotiation_turns where session_id=deal and sequence=2)<>48000 then raise exception 'Wrong second counter'; end if;
  result:=public.poykee_submit_negotiation(a,gen_random_uuid(),deal,1,array['work-a','work-b'],'USD',41000,true,true);
  if result->>'code' is distinct from 'conflict' then raise exception 'Stale revision advanced state'; end if;
  result:=public.poykee_submit_negotiation(a,gen_random_uuid(),deal,2,array['work-a','work-b'],'USD',42000,true,true);
  select * into n from public.poykee_negotiations where id=deal;
  if result->>'code' is distinct from 'ok' or n.status<>'quote' or n.quote_cents<>42000 or n.reviewed_by is not null then raise exception 'Authorized provisional quote failed'; end if;
  -- Changing physical identity or availability after the quote must block proceeding.
  update public.poykee_verified_stock set stock_ref='FR-A-NEW' where product_id='work-a';
  result:=public.poykee_proceed_negotiation(a,deal,3);
  if result->>'code' is distinct from 'conflict' then raise exception 'Changed physical identity accepted'; end if;
  update public.poykee_verified_stock set stock_ref='FR-A',status='sold' where product_id='work-a';
  result:=public.poykee_proceed_negotiation(a,deal,3);
  if result->>'code' is distinct from 'conflict' then raise exception 'Sold work allowed'; end if;
  update public.poykee_verified_stock set status='available' where product_id='work-a';
  result:=public.poykee_proceed_negotiation(b,deal,3);
  if result->>'code' is distinct from 'not_found' then raise exception 'Cross-owner proceed permitted'; end if;
  result:=public.poykee_proceed_negotiation(a,deal,3);
  if result->>'code' is distinct from 'ok' or (select status from public.poykee_negotiations where id=deal)<>'proceed' then raise exception 'Proceed request failed'; end if;
  if (select inventory from public.products where id='work-a')<>1 then raise exception 'Inventory was modified'; end if;
  -- Retail rule allows counters, but not automatic quotes.
  result:=public.poykee_submit_negotiation(b,gen_random_uuid(),null,0,array['work-a'],'USD',29000,true,true);
  other:=(result->>'id')::uuid;
  if (select status from public.poykee_negotiations where id=other)<>'review' then raise exception 'Retail auto quote without authorization'; end if;
  -- EUR remains manual, and only same-currency minima support a personal quote.
  result:=public.poykee_submit_negotiation(b,gen_random_uuid(),null,0,array['work-c'],'EUR',14000,true,true);
  other:=(result->>'id')::uuid;
  if (select status from public.poykee_negotiations where id=other)<>'review' then raise exception 'EUR counter generated'; end if;
  result:=public.poykee_review_negotiation(admin,other,1,'quote',14999);
  if result->>'code' is distinct from 'private_check_failed' then raise exception 'Quote below floor approved'; end if;
  result:=public.poykee_review_negotiation(admin,other,1,'quote',17500);
  if result->>'code' is distinct from 'ok' then raise exception 'Personal EUR quote not approved'; end if;
  -- Stale stock blocks even an otherwise eligible negotiation and manual quote.
  result:=public.poykee_submit_negotiation(c,gen_random_uuid(),null,0,array['work-d'],'USD',11000,true,true);
  other:=(result->>'id')::uuid;
  if (select status from public.poykee_negotiations where id=other)<>'review' then raise exception 'Stale stock counter generated'; end if;
  result:=public.poykee_review_negotiation(admin,other,1,'quote',14500);
  if result->>'code' is distinct from 'private_check_failed' then raise exception 'Stale stock quote approved'; end if;
  -- Global automatic switch off produces a review even for approved trade policy.
  result:=public.poykee_submit_negotiation(c,gen_random_uuid(),null,0,array['work-a'],'USD',20000,false,false);
  if (select status from public.poykee_negotiations where id=(result->>'id')::uuid)<>'review' then raise exception 'Global kill switch bypassed'; end if;
  raise notice 'Synthetic PostgreSQL negotiation integration assertions passed';
end $tests$;
rollback;
-- Drop this entire disposable database after the test, not a real database.
