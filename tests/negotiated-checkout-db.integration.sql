-- Run ONLY against a newly created disposable local database whose name begins
-- poykee_negotiation_test_. The phase-5 fixture guards against real databases.
\set ON_ERROR_STOP on
\ir negotiation-db.integration.sql
alter table public.products add column title text;
\ir ../supabase/drafts/20261227_negotiated_checkout.sql
begin;
insert into auth.users values
 ('11111111-1111-4111-8111-111111111111','admin@example.invalid',now(),'{}'),
 ('22222222-2222-4222-8222-222222222222','trade@example.invalid',now(),'{"poykee_role":"trade","poykee_trade_active":true}'),
 ('33333333-3333-4333-8333-333333333333','retail@example.invalid',now(),'{"poykee_role":"buyer","poykee_buyer_active":true}');
insert into public.products(id,published,inventory,price,image_url,title) values
 ('bank-a',true,1,300,'https://i.ebayimg.com/fake.jpg','Fixture A'),
 ('paypal-b',true,1,300,'https://i.ebayimg.com/fake.jpg','Fixture B'),
 ('cancel-c',true,1,300,'https://i.ebayimg.com/fake.jpg','Fixture C');
insert into public.poykee_verified_stock(stock_ref,product_id,location,status,checked_at,first_verified_at,catalog_linked_at,evidence_ref)
 select 'TEST-'||upper(id),id,'FR','available',now(),now(),now(),'synthetic evidence' from public.products;
insert into public.poykee_trade_price_floors(product_id,currency,floor_cents,revised_by)
 select id,'USD',15000,'11111111-1111-4111-8111-111111111111'::uuid from public.products;
insert into public.poykee_negotiations(owner_id,profile,item_ids,currency,status,revision,basis,quote_cents,quote_expires_at)
 select '22222222-2222-4222-8222-222222222222','trade',array['bank-a'],'USD','proceed',2,b.basis,22000,now()+interval '24 hours' from public.poykee_negotiation_basis(array['bank-a'],'USD') b;
insert into public.poykee_negotiations(owner_id,profile,item_ids,currency,status,revision,basis,quote_cents,quote_expires_at)
 select '33333333-3333-4333-8333-333333333333','retail',array['paypal-b'],'USD','proceed',2,b.basis,24000,now()+interval '24 hours' from public.poykee_negotiation_basis(array['paypal-b'],'USD') b;
insert into public.poykee_negotiations(owner_id,profile,item_ids,currency,status,revision,basis,quote_cents,quote_expires_at)
 select '22222222-2222-4222-8222-222222222222','trade',array['cancel-c'],'USD','proceed',2,b.basis,23000,now()+interval '24 hours' from public.poykee_negotiation_basis(array['cancel-c'],'USD') b;

do $test$
declare
 admin uuid:='11111111-1111-4111-8111-111111111111';
 pro uuid:='22222222-2222-4222-8222-222222222222';
 retail uuid:='33333333-3333-4333-8333-333333333333';
 sa uuid; sb uuid; sc uuid; a uuid; b uuid; c uuid;
 d jsonb:='{"name":"Synthetic buyer","line1":"1 Test Street","line2":"","city":"New York","region":"NY","postal":"10001","country":"US"}';
 bank jsonb:='{"beneficiary":"Synthetic merchant","bank":"Fixture bank","account":"TEST00123456","swift":"TESTUS00","routing":""}';
 r jsonb; o public.poykee_orders%rowtype;
begin
 if has_table_privilege('authenticated','public.poykee_orders','SELECT') or
    has_function_privilege('authenticated','public.poykee_record_payment(uuid,uuid,text,text,text,integer,text)','EXECUTE') or
    has_table_privilege('service_role','public.poykee_orders','UPDATE') then raise exception 'Unsafe payment permissions'; end if;
 select id into sa from public.poykee_negotiations where item_ids=array['bank-a'];
 select id into sb from public.poykee_negotiations where item_ids=array['paypal-b'];
 select id into sc from public.poykee_negotiations where item_ids=array['cancel-c'];
 r:=public.poykee_save_order_delivery(retail,sa,d);
 if r->>'code' is distinct from 'not_found' then raise exception 'Foreign delivery accepted'; end if;
 r:=public.poykee_save_order_delivery(pro,sa,d);
 if r->>'code' is distinct from 'ok' then raise exception 'Delivery failed: %',r; end if;
 r:=public.poykee_issue_order(admin,sa,2,0,1500,500);
 if r->>'code' is distinct from 'conflict' then raise exception 'Stale address accepted'; end if;
 r:=public.poykee_issue_order(admin,sa,2,1,1500,500);
 if r->>'code' is distinct from 'ok' then raise exception 'Issue failed: %',r; end if;
 a:=(r->>'id')::uuid;select * into o from public.poykee_orders where id=a;
 if o.artwork_cents is distinct from 22000 or o.total_cents is distinct from 24000 or o.status is distinct from 'awaiting_method' then raise exception 'Agreed price was not frozen'; end if;
 if (select inventory from public.products where id='bank-a') is distinct from 0 or (select status from public.poykee_verified_stock where product_id='bank-a') is distinct from 'reserved' then raise exception 'Physical hold failed'; end if;
 r:=public.poykee_issue_order(admin,sa,2,1,1500,500);
 if r->>'code' is distinct from 'conflict' then raise exception 'Duplicate order allowed'; end if;
 r:=public.poykee_save_order_delivery(pro,sa,d);
 if r->>'code' is distinct from 'conflict' then raise exception 'Frozen address editable'; end if;
 r:=public.poykee_order_step(retail,a,'choose','bank_transfer',bank,null);
 if r->>'code' is distinct from 'not_found' then raise exception 'Cross-owner order visible'; end if;
 r:=public.poykee_order_step(pro,a,'choose','bank_transfer',bank,null);
 if r->>'code' is distinct from 'ok' or (select status from public.poykee_orders where id=a) is distinct from 'awaiting_transfer' then raise exception 'Trade bank failed'; end if;
 r:=public.poykee_order_step(pro,a,'choose','paypal',null,null);
 if r->>'code' is distinct from 'conflict' then raise exception 'Second method allowed'; end if;
 r:=public.poykee_record_payment(admin,a,'bank_transfer',null,'FIXTURE-TRANSFER-1',23999,'USD');
 if r->>'code' is distinct from 'amount_mismatch' then raise exception 'Partial bank payment accepted'; end if;
 r:=public.poykee_record_payment(admin,a,'bank_transfer',null,'FIXTURE-TRANSFER-1',24000,'EUR');
 if r->>'code' is distinct from 'amount_mismatch' then raise exception 'Wrong currency accepted'; end if;
 r:=public.poykee_record_payment(admin,a,'bank_transfer',null,'FIXTURE-TRANSFER-1',24000,'USD');
 if r->>'status' is distinct from 'paid' then raise exception 'Receipt not recorded'; end if;
 if (select published from public.products where id='bank-a') is distinct from false or (select status from public.poykee_verified_stock where product_id='bank-a') is distinct from 'sold' then raise exception 'Paid stock not sold'; end if;
 r:=public.poykee_record_payment(admin,a,'bank_transfer',null,'FIXTURE-TRANSFER-1',24000,'USD');
 if r->>'status' is distinct from 'paid' then raise exception 'Settlement replay failed'; end if;
 r:=public.poykee_save_order_delivery(retail,sb,d);r:=public.poykee_issue_order(admin,sb,2,1,0,0);
 if r->>'code' is distinct from 'ok' then raise exception 'Retail issue failed'; end if;
 b:=(r->>'id')::uuid;
 r:=public.poykee_order_step(retail,b,'choose','bank_transfer',bank,null);
 if r->>'code' is distinct from 'forbidden' then raise exception 'Retail bank payment accepted'; end if;
 r:=public.poykee_order_step(retail,b,'choose','paypal',null,null);
 if r->>'code' is distinct from 'ok' then raise exception 'PayPal selection failed'; end if;
 r:=public.poykee_order_step(retail,b,'create_begin',null,null,null);
 if r->>'code' is distinct from 'ok' then raise exception 'Create begin failed'; end if;
 r:=public.poykee_order_step(retail,b,'bind',null,null,'FIXTUREORDER');
 if r->>'provider_id' is distinct from 'FIXTUREORDER' then raise exception 'Provider ID was not bound'; end if;
 r:=public.poykee_order_step(retail,b,'capture_begin',null,null,'WRONGORDER');
 if r->>'code' is distinct from 'conflict' then raise exception 'Wrong provider order accepted'; end if;
 r:=public.poykee_order_step(retail,b,'capture_begin',null,null,'FIXTUREORDER');
 if r->>'code' is distinct from 'ok' then raise exception 'Capture begin failed'; end if;
 -- This synthetic call stands in only for the verified provider response.
 update public.poykee_verified_stock set status='sold' where product_id='paypal-b';
 r:=public.poykee_record_payment(retail,b,'paypal','FIXTUREORDER','FIXTURECAPTURE',24000,'USD');
 if r->>'status' is distinct from 'paid_review' then raise exception 'Captured funds lost after stock conflict'; end if;
 r:=public.poykee_save_order_delivery(pro,sc,d);r:=public.poykee_issue_order(admin,sc,2,1,0,0);
 if r->>'code' is distinct from 'ok' then raise exception 'Cancel fixture issue failed'; end if;
 c:=(r->>'id')::uuid;
 r:=public.poykee_cancel_unpaid_order(admin,c,false);
 if r->>'code' is distinct from 'ok' or (select inventory from public.products where id='cancel-c') is distinct from 1 then raise exception 'Unchosen cancellation failed'; end if;
 raise notice 'Synthetic fixed-price checkout SQL assertions passed';
end $test$;
rollback;
