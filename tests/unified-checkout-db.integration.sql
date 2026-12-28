-- Disposable database only; prior fixtures guard database name.
\set ON_ERROR_STOP on
\ir negotiated-checkout-db.integration.sql
\ir ../supabase/drafts/20261227_bank_configuration_only.sql
\ir ../supabase/drafts/20261228_private_bank_addresses.sql
\ir ../supabase/drafts/20261227_unified_checkout_and_bank.sql
begin;
insert into auth.users values
 ('11111111-1111-4111-8111-111111111111','admin@example.invalid',now(),'{}'),
 ('22222222-2222-4222-8222-222222222222','trade@example.invalid',now(),'{"poykee_role":"trade","poykee_trade_active":true}'),
 ('33333333-3333-4333-8333-333333333333','retail@example.invalid',now(),'{"poykee_role":"buyer","poykee_buyer_active":true}');
insert into public.products(id,published,inventory,price,image_url,title) values
 ('catalog-a',true,1,300,'https://i.ebayimg.com/fake.jpg','Fixture A'),
 ('catalog-b',true,1,100,'https://i.ebayimg.com/fake.jpg','Fixture B'),
 ('catalog-c',true,1,50,'https://i.ebayimg.com/fake.jpg','Fixture C');
insert into public.poykee_verified_stock(stock_ref,product_id,location,status,checked_at,first_verified_at,catalog_linked_at,evidence_ref)
 select 'TEST-'||upper(id),id,'FR','available',now(),now(),now(),'synthetic evidence' from public.products;
do $test$
declare
 admin uuid:='11111111-1111-4111-8111-111111111111';
 pro uuid:='22222222-2222-4222-8222-222222222222';
 retail uuid:='33333333-3333-4333-8333-333333333333';
 sa uuid; sb uuid; duplicate uuid; a uuid; b uuid;
 d jsonb:='{"name":"Synthetic buyer","line1":"1 Test Street","line2":"","city":"New York","region":"NY","postal":"10001","country":"US"}';
 bank jsonb:='{"beneficiary":"Synthetic merchant","bank":"Fixture bank","account":"TEST00123456","swift":"TESTUS00","routing":"","bank_address":"Synthetic bank address"}';
 new_bank jsonb:='{"beneficiary":"Synthetic merchant","bank":"Fixture bank","account":"TEST99999999","swift":"TESTUS00","routing":"","bank_address":"Synthetic bank address"}';
 r jsonb;
begin
 if has_table_privilege('authenticated','public.poykee_bank_accounts','SELECT') or
    not has_table_privilege('service_role','public.poykee_bank_accounts','UPDATE') or
    has_function_privilege('authenticated','public.poykee_update_bank_addresses(uuid,text,integer,text,text)','EXECUTE') or
    has_function_privilege('authenticated','public.poykee_request_catalogue_purchase(uuid,text[],integer)','EXECUTE') or
    has_function_privilege('authenticated','public.poykee_save_bank_account(uuid,text,text,integer,jsonb,boolean)','EXECUTE') then raise exception 'Unsafe access'; end if;
 r:=public.poykee_save_bank_account(admin,'USD','US',0,bank,true);
 if r->>'code' is distinct from 'ok' then raise exception 'Bank config failed: %',r; end if;
 r:=public.poykee_save_bank_account(admin,'USD','US',0,new_bank,true);
 if r->>'code' is distinct from 'conflict' then raise exception 'Stale settings accepted'; end if;
 r:=public.poykee_request_catalogue_purchase(pro,array['catalog-a'],29999);
 if r->>'code' is distinct from 'amount_mismatch' then raise exception 'Wrong listed price accepted: %',r; end if;
 r:=public.poykee_request_catalogue_purchase(pro,array['catalog-a'],30000);
 if r->>'code' is distinct from 'ok' then raise exception 'Public purchase failed: %',r; end if;
 sa:=(r->>'id')::uuid;
 r:=public.poykee_request_catalogue_purchase(pro,array['catalog-a'],30000);
 if r->>'code' is distinct from 'existing' or (r->>'id')::uuid is distinct from sa then raise exception 'Duplicate request'; end if;
 r:=public.poykee_request_catalogue_purchase(retail,array['catalog-a'],30000);
 duplicate:=(r->>'id')::uuid;
 r:=public.poykee_save_order_delivery(pro,sa,d);
 r:=public.poykee_issue_order(admin,sa,1,1,1500,500);
 if r->>'code' is distinct from 'ok' then raise exception 'Catalogue issue failed: %',r; end if;
 a:=(r->>'id')::uuid;
 if (select total_cents from public.poykee_orders where id=a) is distinct from 32000 then raise exception 'Total not persisted'; end if;
 r:=public.poykee_save_order_delivery(retail,duplicate,d);
 r:=public.poykee_issue_order(admin,duplicate,1,1,0,0);
 if r->>'code' is distinct from 'stock_conflict' then raise exception 'Double hold accepted: %',r; end if;
 r:=public.poykee_order_step(pro,a,'choose','bank_transfer',new_bank,null);
 if r->>'code' is distinct from 'forbidden' then raise exception 'Supplied bank account accepted'; end if;
 r:=public.poykee_order_step(pro,a,'choose','bank_transfer',null,null);
 if r->>'code' is distinct from 'ok' or (select bank_details from public.poykee_orders where id=a) is distinct from bank then raise exception 'Bank snapshot failed: %',r; end if;
 r:=public.poykee_update_bank_addresses(admin,'USD',1,'New synthetic bank address',null);
 if r->>'code' is distinct from 'ok' then raise exception 'Address update failed'; end if;
 if (select details - 'bank_address' from public.poykee_bank_accounts where currency='USD') is distinct from (bank - 'bank_address') then raise exception 'Address update changed unrelated data'; end if;
 r:=public.poykee_update_bank_addresses(admin,'USD',1,'Stale address',null);
 if r->>'code' is distinct from 'conflict' then raise exception 'Stale address update accepted'; end if;
 r:=public.poykee_save_bank_account(admin,'USD','US',2,new_bank,true);
 if r->>'code' is distinct from 'ok' then raise exception 'Revision change failed'; end if;
 r:=public.poykee_disable_bank_account(admin,'USD',3);
 if r->>'code' is distinct from 'ok' then raise exception 'Disable failed'; end if;
 if (select bank_details from public.poykee_orders where id=a) is distinct from bank then raise exception 'Prior order bank account changed'; end if;
 r:=public.poykee_request_catalogue_purchase(retail,array['catalog-b'],10000);
 sb:=(r->>'id')::uuid;
 r:=public.poykee_save_order_delivery(retail,sb,d);
 r:=public.poykee_issue_order(admin,sb,1,1,0,0);
 if r->>'code' is distinct from 'ok' then raise exception 'Retail issue failed: %',r; end if;
 b:=(r->>'id')::uuid;
 r:=public.poykee_order_step(retail,b,'choose','bank_transfer',null,null);
 if r->>'code' is distinct from 'forbidden' then raise exception 'Retail bank allowed'; end if;
 r:=public.poykee_order_step(retail,b,'choose','paypal',null,null);
 if r->>'code' is distinct from 'ok' then raise exception 'Retail PayPal blocked'; end if;
 r:=public.poykee_request_catalogue_purchase(pro,array['catalog-c'],5000);
 if r->>'code' is distinct from 'ok' then raise exception 'Second trade request failed'; end if;
 sa:=(r->>'id')::uuid;
 r:=public.poykee_save_order_delivery(pro,sa,d);
 r:=public.poykee_issue_order(admin,sa,1,1,0,0);
 if r->>'code' is distinct from 'ok' then raise exception 'Trade issue failed'; end if;
 r:=public.poykee_order_step(pro,(r->>'id')::uuid,'choose','bank_transfer',null,null);
 if r->>'code' is distinct from 'forbidden' then raise exception 'Disabled bank accepted'; end if;
 raise notice 'Synthetic unified checkout SQL assertions passed';
end $test$;
rollback;
