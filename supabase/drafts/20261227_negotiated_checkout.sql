-- LOCAL DRAFT ONLY. Requires phase-3/4/5 schema + isolated testing.
-- No existing orders, banking details, credentials, prices or stock changed.
-- Activate ONLY after legacy checkout is stopped/drained and cross-channel
-- reservation workflow is confirmed. Money amounts are integer minor units.
begin;
create table public.poykee_order_delivery (
  session_id uuid primary key references public.poykee_negotiations(id),
  owner_id uuid not null references auth.users(id),
  delivery jsonb not null,
  revision integer not null default 1 check(revision>0),
  updated_at timestamptz not null default now()
);
create table public.poykee_orders (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references public.poykee_negotiations(id),
  owner_id uuid not null references auth.users(id),
  profile text not null check(profile in ('trade','retail')),
  currency text not null check(currency in ('USD','EUR')),
  item_ids text[] not null check(cardinality(item_ids) between 1 and 12),
  basis jsonb not null,
  item_names text[] not null check(cardinality(item_names)=cardinality(item_ids)),
  artwork_cents integer not null check(artwork_cents between 1 and 100000000),
  shipping_cents integer not null check(shipping_cents between 0 and 100000000),
  tax_cents integer not null check(tax_cents between 0 and 100000000),
  total_cents integer generated always as (artwork_cents+shipping_cents+tax_cents) stored check(total_cents between 1 and 100000000),
  delivery jsonb not null,
  issued_by uuid not null references auth.users(id),
  status text not null check(status in ('awaiting_method','awaiting_transfer','paypal_pending','paypal_creating','paypal_ready','paypal_capturing','paid','paid_review','cancelled')),
  method text check(method in ('paypal','bank_transfer')),
  bank_details jsonb,
  paypal_order_id text unique,
  paypal_create_started_at timestamptz,
  paypal_capture_started_at timestamptz,
  payment_reference text unique,
  received_cents integer,
  paid_at timestamptz,
  confirmed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '72 hours',
  check(method is distinct from 'bank_transfer' or (profile='trade' and bank_details is not null)),
  check(bank_details is null or method='bank_transfer'),
  check((status in ('paid','paid_review'))=(paid_at is not null)),
  check(paid_at is null or (received_cents is not null and received_cents=total_cents and payment_reference is not null))
);
create index poykee_orders_owner on public.poykee_orders(owner_id,created_at desc);
-- Unique active physical hold (retained permanently for paid or uncertain
-- payments). The stock register is also changed to reserved inside the issue tx.
create table public.poykee_order_items (
  product_id text primary key,
  stock_ref text not null unique,
  order_id uuid not null references public.poykee_orders(id)
);
alter table public.poykee_order_delivery enable row level security;
alter table public.poykee_orders enable row level security;
alter table public.poykee_order_items enable row level security;
revoke all on public.poykee_order_delivery,public.poykee_orders,public.poykee_order_items from public,anon,authenticated,service_role;
grant select on public.poykee_order_delivery,public.poykee_orders,public.poykee_order_items to service_role;

create function public.poykee_save_order_delivery(p_owner uuid,p_session uuid,p_delivery jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n public.poykee_negotiations%rowtype;
begin
  select * into n from public.poykee_negotiations where id=p_session and owner_id=p_owner for update;
  if not found then return jsonb_build_object('code','not_found'); end if;
  if public.poykee_negotiation_profile(p_owner) is distinct from n.profile then return jsonb_build_object('code','forbidden'); end if;
  if n.status<>'proceed' or exists(select 1 from public.poykee_orders where session_id=p_session) then return jsonb_build_object('code','conflict'); end if;
  if p_delivery is null or jsonb_typeof(p_delivery)<>'object' or
     not (p_delivery ?& array['name','line1','line2','city','region','postal','country']) or
     (select count(*) from jsonb_object_keys(p_delivery))<>7 or
     exists(select 1 from jsonb_each(p_delivery) x where jsonb_typeof(x.value)<>'string' or char_length(x.value#>>'{}')>150) or
     coalesce(trim(p_delivery->>'name'),'')='' or coalesce(trim(p_delivery->>'line1'),'')='' or
     coalesce(trim(p_delivery->>'city'),'')='' or coalesce(p_delivery->>'country','')!~'^[A-Z]{2}$'
    then return jsonb_build_object('code','invalid'); end if;
  insert into public.poykee_order_delivery(session_id,owner_id,delivery) values(n.id,p_owner,p_delivery)
    on conflict(session_id) do update set delivery=excluded.delivery,revision=public.poykee_order_delivery.revision+1,updated_at=now();
  return jsonb_build_object('code','ok');
end; $$;

-- Lock the existing catalogue and physical rows in stable order. Never release
-- holds automatically after a payment method was selected.
create function public.poykee_issue_order(p_admin uuid,p_session uuid,p_revision integer,p_delivery_revision integer,p_shipping integer,p_tax integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n public.poykee_negotiations%rowtype; d public.poykee_order_delivery%rowtype; b record; new_id uuid;
begin
  if not exists(select 1 from auth.users where id=p_admin and email_confirmed_at is not null) then return jsonb_build_object('code','forbidden'); end if;
  select * into n from public.poykee_negotiations where id=p_session for update;
  if not found then return jsonb_build_object('code','not_found'); end if;
  if n.status<>'proceed' or n.revision is distinct from p_revision or n.quote_cents is null or
     public.poykee_negotiation_profile(n.owner_id) is distinct from n.profile or
     exists(select 1 from public.poykee_orders where session_id=n.id) then return jsonb_build_object('code','conflict'); end if;
  select * into d from public.poykee_order_delivery where session_id=n.id and owner_id=n.owner_id for update;
  if not found or d.revision is distinct from p_delivery_revision then return jsonb_build_object('code','conflict'); end if;
  if p_shipping is null or p_tax is null or p_shipping not between 0 and 100000000 or p_tax not between 0 and 100000000
     or n.quote_cents::bigint+p_shipping+p_tax>100000000 then return jsonb_build_object('code','invalid'); end if;
  -- Unique artworks must have exactly one physically available catalogue unit.
  perform p.id from public.products p where p.id::text=any(n.item_ids) order by p.id for update;
  perform s.stock_ref from public.poykee_verified_stock s where s.product_id=any(n.item_ids) order by s.stock_ref for update;
  select * into b from public.poykee_negotiation_basis(n.item_ids,n.currency);
  if b.ready is not true or n.basis is distinct from b.basis or n.quote_cents<b.floor_cents
     or (n.currency='USD' and n.quote_cents>b.list_cents)
     or (select count(*) from public.products p where p.id::text=any(n.item_ids) and p.inventory=1)<>cardinality(n.item_ids)
     or exists(select 1 from public.poykee_order_items h join public.poykee_verified_stock s on h.product_id=s.product_id or h.stock_ref=s.stock_ref where s.product_id=any(n.item_ids))
     then return jsonb_build_object('code','stock_conflict'); end if;
  insert into public.poykee_orders(session_id,owner_id,profile,currency,item_ids,basis,item_names,artwork_cents,shipping_cents,tax_cents,delivery,issued_by,status)
    values(n.id,n.owner_id,n.profile,n.currency,n.item_ids,n.basis,
      array(select coalesce(p.title,p.id::text) from unnest(n.item_ids) with ordinality r(id,pos) join public.products p on p.id::text=r.id order by r.pos),
      n.quote_cents,p_shipping,p_tax,d.delivery,p_admin,'awaiting_method') returning id into new_id;
  insert into public.poykee_order_items(product_id,stock_ref,order_id)
    select s.product_id,s.stock_ref,new_id from public.poykee_verified_stock s where s.product_id=any(n.item_ids);
  update public.poykee_verified_stock set status='reserved' where product_id=any(n.item_ids);
  update public.products set inventory=0 where id::text=any(n.item_ids);
  return jsonb_build_object('code','ok','id',new_id);
end; $$;

-- Verify that the reserved exact physical identities still belong to this
-- order. Before payment also validate catalogue basis and current private floors.
create function public.poykee_order_stock_ok(p_order uuid,p_before_payment boolean) returns boolean
language plpgsql set search_path='' as $$
declare o public.poykee_orders%rowtype; b jsonb; held_count bigint; floors_count bigint; floors_total bigint;
begin
  select * into o from public.poykee_orders where id=p_order;
  if not found then return false; end if;
  perform p.id from public.products p where p.id::text=any(o.item_ids) order by p.id for update;
  perform s.stock_ref from public.poykee_verified_stock s where s.product_id=any(o.item_ids) order by s.stock_ref for update;
  select count(*),jsonb_agg(jsonb_build_array(h.product_id,p.price::numeric,h.stock_ref) order by h.product_id)
    into held_count,b
    from public.poykee_order_items h join public.products p on p.id::text=h.product_id
    join public.poykee_verified_stock s on s.product_id=h.product_id and s.stock_ref=h.stock_ref
    where h.order_id=o.id and h.product_id=any(o.item_ids) and p.inventory=0 and p.published is true and s.status='reserved';
  if held_count<>cardinality(o.item_ids) then return false; end if;
  if p_before_payment then
    perform f.product_id from public.poykee_trade_price_floors f where f.product_id=any(o.item_ids) order by f.product_id for share;
    select count(*),coalesce(sum(floor_cents),0) into floors_count,floors_total from public.poykee_trade_price_floors f
      where f.product_id=any(o.item_ids) and f.currency=o.currency;
    if b is distinct from o.basis or floors_count<>cardinality(o.item_ids) or floors_total>o.artwork_cents then return false; end if;
  end if;
  return true;
end; $$;

-- Every buyer step is scoped to the current confirmed owner/profile. The
-- service verifies PayPal and supplies its provider order ID, never the browser.
create function public.poykee_order_step(p_owner uuid,p_order uuid,p_action text,p_method text,p_bank jsonb,p_provider_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.poykee_orders%rowtype;
begin
  select * into o from public.poykee_orders where id=p_order and owner_id=p_owner for update;
  if not found then return jsonb_build_object('code','not_found'); end if;
  if public.poykee_negotiation_profile(p_owner) is distinct from o.profile then return jsonb_build_object('code','forbidden'); end if;
  if p_action='choose' then
    if o.method=p_method and o.status not in ('cancelled','paid','paid_review') then return jsonb_build_object('code','ok'); end if;
    if o.status<>'awaiting_method' or o.expires_at<=now() or not public.poykee_order_stock_ok(o.id,true) then return jsonb_build_object('code','conflict'); end if;
    if p_method='bank_transfer' then
      if o.profile<>'trade' or p_bank is null or jsonb_typeof(p_bank)<>'object' or
        not(p_bank ?& array['beneficiary','bank','account','swift','routing']) or
        (select count(*) from jsonb_object_keys(p_bank))<>5 or
        exists(select 1 from jsonb_each(p_bank) x where jsonb_typeof(x.value)<>'string' or char_length(x.value#>>'{}')>120) or
        coalesce(trim(p_bank->>'beneficiary'),'')='' or coalesce(trim(p_bank->>'bank'),'')='' or coalesce(trim(p_bank->>'account'),'')=''
        then return jsonb_build_object('code','forbidden'); end if;
      update public.poykee_orders set method='bank_transfer',bank_details=p_bank,status='awaiting_transfer' where id=o.id;
    elsif p_method='paypal' then
      update public.poykee_orders set method='paypal',status='paypal_pending' where id=o.id;
    else return jsonb_build_object('code','invalid'); end if;
  elsif p_action='create_begin' then
    if o.method is distinct from 'paypal' or o.expires_at<=now() or o.status not in ('paypal_pending','paypal_creating','paypal_ready')
      then return jsonb_build_object('code','conflict'); end if;
    if not public.poykee_order_stock_ok(o.id,true) then return jsonb_build_object('code','stock_conflict'); end if;
    if o.paypal_order_id is not null then return jsonb_build_object('code','ok','provider_id',o.paypal_order_id); end if;
    if o.paypal_create_started_at is not null and o.paypal_create_started_at<now()-interval '30 minutes'
      then return jsonb_build_object('code','reconcile'); end if;
    update public.poykee_orders set status='paypal_creating',paypal_create_started_at=coalesce(paypal_create_started_at,now()) where id=o.id;
  elsif p_action='bind' then
    if o.method is distinct from 'paypal' or p_provider_id is null or p_provider_id!~'^[A-Za-z0-9-]{1,64}$'
      then return jsonb_build_object('code','invalid'); end if;
    if o.paypal_order_id=p_provider_id then return jsonb_build_object('code','ok','provider_id',p_provider_id); end if;
    if o.status<>'paypal_creating' or o.paypal_order_id is not null then return jsonb_build_object('code','conflict'); end if;
    update public.poykee_orders set paypal_order_id=p_provider_id,status='paypal_ready' where id=o.id;
    return jsonb_build_object('code','ok','provider_id',p_provider_id);
  elsif p_action='capture_begin' then
    if o.method is distinct from 'paypal' or o.paypal_order_id is null or o.paypal_order_id is distinct from p_provider_id
       or o.status not in ('paypal_ready','paypal_capturing') then return jsonb_build_object('code','conflict'); end if;
    if o.expires_at<=now() or not public.poykee_order_stock_ok(o.id,true) then return jsonb_build_object('code','stock_conflict'); end if;
    if o.paypal_capture_started_at is not null and o.paypal_capture_started_at<now()-interval '30 minutes'
      then return jsonb_build_object('code','reconcile'); end if;
    update public.poykee_orders set status='paypal_capturing',paypal_capture_started_at=coalesce(paypal_capture_started_at,now()) where id=o.id;
  else return jsonb_build_object('code','invalid'); end if;
  return jsonb_build_object('code','ok');
end; $$;

-- Only the server calls this after fetching and verifying the completed PayPal
-- capture, or after authenticated administrator confirms actual cleared bank funds.
-- A captured payment must be recorded even if a concurrent external sale needs
-- human intervention; never retry/charge again in that state.
create function public.poykee_record_payment(p_actor uuid,p_order uuid,p_method text,p_provider_id text,p_reference text,p_received integer,p_currency text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.poykee_orders%rowtype; final_status text; unique_reference text;
begin
  select * into o from public.poykee_orders where id=p_order for update;
  if not found then return jsonb_build_object('code','not_found'); end if;
  if p_method='paypal' then
    if o.owner_id<>p_actor or
      o.paypal_order_id is null or o.paypal_order_id is distinct from p_provider_id or p_reference is null or p_reference!~'^[A-Za-z0-9-]{1,64}$'
      then return jsonb_build_object('code','forbidden'); end if;
    unique_reference:='paypal:'||p_reference;
  elsif p_method='bank_transfer' then
    if o.profile<>'trade' or not exists(select 1 from auth.users where id=p_actor and email_confirmed_at is not null) or
      p_reference is null or trim(p_reference)='' or char_length(p_reference)>120 then return jsonb_build_object('code','forbidden'); end if;
    unique_reference:='bank:'||upper(trim(p_reference));
  else return jsonb_build_object('code','invalid'); end if;
  if o.method is distinct from p_method or p_received is distinct from o.total_cents or p_currency is distinct from o.currency then return jsonb_build_object('code','amount_mismatch'); end if;
  if o.status in ('paid','paid_review') then
    if o.payment_reference=unique_reference then return jsonb_build_object('code','ok','status',o.status); end if;
    return jsonb_build_object('code','conflict');
  end if;
  if (p_method='bank_transfer' and o.status not in ('awaiting_transfer','cancelled')) or
     (p_method='paypal' and o.status not in ('paypal_ready','paypal_capturing'))
    then return jsonb_build_object('code','conflict'); end if;
  -- Serialize same settlement reference across orders; unique constraint also protects.
  perform pg_advisory_xact_lock(hashtextextended(unique_reference,28176));
  if exists(select 1 from public.poykee_orders where payment_reference=unique_reference and id<>o.id) then return jsonb_build_object('code','conflict'); end if;
  final_status:=case when o.status<>'cancelled' and public.poykee_order_stock_ok(o.id,false) then 'paid' else 'paid_review' end;
  update public.poykee_orders set status=final_status,payment_reference=unique_reference,received_cents=p_received,
    paid_at=now(),confirmed_by=case when p_method='bank_transfer' then p_actor end where id=o.id;
  if final_status='paid' then
    update public.poykee_verified_stock set status='sold' where product_id=any(o.item_ids);
    update public.products set inventory=0,published=false where id::text=any(o.item_ids);
  end if;
  return jsonb_build_object('code','ok','status',final_status);
end; $$;

-- An untouched request can be cancelled. For a bank selection the admin must
-- explicitly confirm no transfer underway. Late funds are still recorded for
-- review, never treated as a new sale. Uncertain PayPal is never auto-released.
create function public.poykee_cancel_unpaid_order(p_admin uuid,p_order uuid,p_bank_confirmed boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.poykee_orders%rowtype;
begin
  if not exists(select 1 from auth.users where id=p_admin and email_confirmed_at is not null) then return jsonb_build_object('code','forbidden'); end if;
  select * into o from public.poykee_orders where id=p_order for update;
  if not found then return jsonb_build_object('code','not_found'); end if;
  if not ((o.status='awaiting_method' and o.method is null) or (o.status='awaiting_transfer' and o.method='bank_transfer' and p_bank_confirmed is true)) or not public.poykee_order_stock_ok(o.id,false) then return jsonb_build_object('code','conflict'); end if;
  update public.poykee_verified_stock set status='available' where product_id=any(o.item_ids);
  update public.products set inventory=1 where id::text=any(o.item_ids);
  delete from public.poykee_order_items where order_id=o.id;
  update public.poykee_orders set status='cancelled' where id=o.id;
  return jsonb_build_object('code','ok');
end; $$;

revoke all on function public.poykee_order_stock_ok(uuid,boolean) from public,anon,authenticated,service_role;
revoke all on function public.poykee_save_order_delivery(uuid,uuid,jsonb),public.poykee_issue_order(uuid,uuid,integer,integer,integer,integer),public.poykee_order_step(uuid,uuid,text,text,jsonb,text),public.poykee_record_payment(uuid,uuid,text,text,text,integer,text),public.poykee_cancel_unpaid_order(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.poykee_save_order_delivery(uuid,uuid,jsonb),public.poykee_issue_order(uuid,uuid,integer,integer,integer,integer),public.poykee_order_step(uuid,uuid,text,text,jsonb,text),public.poykee_record_payment(uuid,uuid,text,text,text,integer,text),public.poykee_cancel_unpaid_order(uuid,uuid,boolean) to service_role;
commit;
