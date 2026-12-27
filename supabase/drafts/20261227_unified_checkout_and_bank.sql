-- LOCAL DRAFT phase 7. Apply AFTER negotiated checkout, ONLY on a disposable database first.
-- One order pipeline for public catalogue price and negotiated offers.
-- Stored bank settings are not populated by this migration.
begin;
alter table public.poykee_negotiations add column purchase_kind text not null default 'negotiated'
  check(purchase_kind in ('negotiated','catalogue'));

create table public.poykee_bank_accounts (
  currency text primary key check(currency in ('USD','EUR')),
  country text not null check(country~'^[A-Z]{2}$'),
  enabled boolean not null default false,
  details jsonb not null,
  revision integer not null check(revision>0),
  updated_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now()
);
alter table public.poykee_bank_accounts enable row level security;
revoke all on public.poykee_bank_accounts from public,anon,authenticated,service_role;
grant select on public.poykee_bank_accounts to service_role;

create function public.poykee_valid_bank_details(d jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
begin
  if d is null or jsonb_typeof(d)<>'object' then return false; end if;
  return (d ?& array['beneficiary','bank','account','swift','routing'])
    and (select count(*) from jsonb_object_keys(d))=5
    and not exists(select 1 from jsonb_each(d) e where jsonb_typeof(e.value)<>'string'
      or char_length(e.value#>>'{}')>120 or (e.value#>>'{}')~'[[:cntrl:]]')
    and coalesce(trim(d->>'beneficiary'),'')<>'' and coalesce(trim(d->>'bank'),'')<>''
    and coalesce(d->>'account','')~'^[A-Za-z0-9 -]{4,60}$'
    and char_length(regexp_replace(coalesce(d->>'account',''),'[ -]','','g'))>=4
    and (d->>'swift'='' or d->>'swift'~'^[A-Z0-9]{8}([A-Z0-9]{3})?$')
    and char_length(d->>'routing')<=60
    and (trim(d->>'swift')<>'' or trim(d->>'routing')<>'');
end; $$;
alter table public.poykee_bank_accounts add check(public.poykee_valid_bank_details(details));

-- The application's verified administrator is the only permitted caller of
-- these service-only functions. Version checks prevent silent overwrites.
create function public.poykee_save_bank_account(p_admin uuid,p_currency text,p_country text,p_revision integer,p_details jsonb,p_enabled boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare current_revision integer;
begin
  if not exists(select 1 from auth.users where id=p_admin and email_confirmed_at is not null) then return jsonb_build_object('code','forbidden'); end if;
  if p_currency is null or p_currency not in ('USD','EUR') or p_country is null or p_country!~'^[A-Z]{2}$'
    or p_revision is null or p_revision not between 0 and 1000000 or p_enabled is null
    or public.poykee_valid_bank_details(p_details) is not true then return jsonb_build_object('code','invalid'); end if;
  perform pg_advisory_xact_lock(hashtextextended('poykee-bank-'||p_currency,7719));
  select revision into current_revision from public.poykee_bank_accounts where currency=p_currency for update;
  if coalesce(current_revision,0)<>p_revision then return jsonb_build_object('code','conflict'); end if;
  insert into public.poykee_bank_accounts(currency,country,details,enabled,revision,updated_by)
    values(p_currency,p_country,p_details,p_enabled,p_revision+1,p_admin)
    on conflict(currency) do update set country=excluded.country,details=excluded.details,enabled=excluded.enabled,
      revision=excluded.revision,updated_by=excluded.updated_by,updated_at=now();
  return jsonb_build_object('code','ok');
end; $$;
create function public.poykee_disable_bank_account(p_admin uuid,p_currency text,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from auth.users where id=p_admin and email_confirmed_at is not null) then return jsonb_build_object('code','forbidden'); end if;
  if p_currency is null or p_currency not in ('USD','EUR') or p_revision is null or p_revision<1 then return jsonb_build_object('code','invalid'); end if;
  perform pg_advisory_xact_lock(hashtextextended('poykee-bank-'||p_currency,7719));
  update public.poykee_bank_accounts set enabled=false,revision=revision+1,updated_by=p_admin,updated_at=now()
    where currency=p_currency and revision=p_revision;
  if not found then return jsonb_build_object('code','conflict'); end if;
  return jsonb_build_object('code','ok');
end; $$;

-- A catalogue purchase does not require a negotiation floor. The current
-- published USD price is authoritative; a conflicting USD floor blocks it.
-- No conversion of EUR minimums. No unverified or duplicate physical work.
create function public.poykee_catalogue_basis(ids text[])
returns table(list_cents bigint,floor_cents bigint,basis jsonb,ready boolean)
language plpgsql set search_path='' as $$
begin
  perform p.id from public.products p where p.id::text=any(ids) order by p.id for share;
  perform s.stock_ref from public.poykee_verified_stock s where s.product_id=any(ids) order by s.stock_ref for share;
  perform f.product_id from public.poykee_trade_price_floors f where f.product_id=any(ids) order by f.product_id for share;
  return query select coalesce(sum(round(p.price::numeric*100)),0)::bigint,
    coalesce(sum(case when f.currency='USD' then f.floor_cents else 0 end),0)::bigint,
    jsonb_agg(jsonb_build_array(r.id,p.price::numeric,s.stock_ref) order by r.id),
    count(*)=cardinality(ids) and count(*) filter(where p.id is not null and p.published is true
      and p.inventory=1 and p.price::numeric between .01 and 1000000
      and coalesce(p.image_url,'')<>'' and s.status='available'
      and s.checked_at between now()-interval '24 hours' and now()
      and s.first_verified_at is not null and s.first_verified_at<=s.checked_at
      and s.catalog_linked_at is not null and s.catalog_linked_at<=now()
      and char_length(trim(s.evidence_ref))>0
      and (f.product_id is null or f.currency<>'USD' or f.floor_cents<=round(p.price::numeric*100)))=cardinality(ids)
    from unnest(ids) r(id)
    left join public.products p on p.id::text=r.id
    left join public.poykee_verified_stock s on s.product_id=r.id
    left join public.poykee_trade_price_floors f on f.product_id=r.id;
end; $$;
create function public.poykee_request_catalogue_purchase(p_owner uuid,p_ids text[],p_expected_cents integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_profile text; ids text[]; n public.poykee_negotiations%rowtype; b record; new_id uuid;
begin
  actor_profile:=public.poykee_negotiation_profile(p_owner);
  if actor_profile is null then return jsonb_build_object('code','forbidden'); end if;
  if p_ids is null or cardinality(p_ids) not between 1 and 12
    or exists(select 1 from unnest(p_ids) x where x is null or x!~'^[A-Za-z0-9_-]{1,100}$')
    or p_expected_cents is null or p_expected_cents not between 1 and 100000000 then return jsonb_build_object('code','invalid'); end if;
  select array_agg(distinct x order by x) into ids from unnest(p_ids) x;
  if cardinality(ids)<>cardinality(p_ids) then return jsonb_build_object('code','invalid'); end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text,576219));
  select * into n from public.poykee_negotiations where owner_id=p_owner and item_ids=ids for update;
  if found then
    if n.profile<>actor_profile then return jsonb_build_object('code','conflict'); end if;
    return jsonb_build_object('code','existing','id',n.id);
  end if;
  if (select count(*) from public.poykee_negotiations where owner_id=p_owner and created_at>=now()-interval '24 hours')>=12 then return jsonb_build_object('code','conflict'); end if;
  select * into b from public.poykee_catalogue_basis(ids);
  if b.ready is not true or b.list_cents not between 1 and 100000000 then return jsonb_build_object('code','stock_conflict'); end if;
  if b.list_cents<>p_expected_cents then return jsonb_build_object('code','amount_mismatch'); end if;
  insert into public.poykee_negotiations(owner_id,profile,item_ids,currency,status,revision,basis,quote_cents,purchase_kind)
    values(p_owner,actor_profile,ids,'USD','proceed',1,b.basis,b.list_cents,'catalogue') returning id into new_id;
  return jsonb_build_object('code','ok','id',new_id);
end; $$;

create or replace function public.poykee_issue_order(p_admin uuid,p_session uuid,p_revision integer,p_delivery_revision integer,p_shipping integer,p_tax integer)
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
  if n.purchase_kind='catalogue' then
    select * into b from public.poykee_catalogue_basis(n.item_ids);
  else
    select * into b from public.poykee_negotiation_basis(n.item_ids,n.currency);
  end if;
  if b.ready is not true or n.basis is distinct from b.basis or n.quote_cents<b.floor_cents
     or (n.currency='USD' and n.quote_cents>b.list_cents)
     or (n.purchase_kind='catalogue' and (n.currency<>'USD' or n.quote_cents<>b.list_cents))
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

create or replace function public.poykee_order_stock_ok(p_order uuid,p_before_payment boolean) returns boolean
language plpgsql set search_path='' as $$
declare o public.poykee_orders%rowtype; b jsonb; held_count bigint; floors_count bigint; floors_total bigint; kind text;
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
    if b is distinct from o.basis then return false; end if;
    select purchase_kind into kind from public.poykee_negotiations where id=o.session_id;
    if kind='catalogue' then
      if o.currency<>'USD' or exists(select 1 from public.poykee_trade_price_floors f join public.products p on p.id::text=f.product_id
        where f.product_id=any(o.item_ids) and f.currency='USD' and f.floor_cents>round(p.price::numeric*100)) then return false; end if;
    elsif kind is distinct from 'negotiated' or floors_count<>cardinality(o.item_ids) or floors_total>o.artwork_cents then return false; end if;
  end if;
  return true;
end; $$;

create or replace function public.poykee_order_step(p_owner uuid,p_order uuid,p_action text,p_method text,p_bank jsonb,p_provider_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.poykee_orders%rowtype; bank_row public.poykee_bank_accounts%rowtype;
begin
  select * into o from public.poykee_orders where id=p_order and owner_id=p_owner for update;
  if not found then return jsonb_build_object('code','not_found'); end if;
  if public.poykee_negotiation_profile(p_owner) is distinct from o.profile then return jsonb_build_object('code','forbidden'); end if;
  if p_action='choose' then
    if o.method=p_method and o.status not in ('cancelled','paid','paid_review') then return jsonb_build_object('code','ok'); end if;
    if o.status<>'awaiting_method' or o.expires_at<=now() or not public.poykee_order_stock_ok(o.id,true) then return jsonb_build_object('code','conflict'); end if;
    if p_method='bank_transfer' then
      if o.profile<>'trade' or p_bank is not null then return jsonb_build_object('code','forbidden'); end if;
      select * into bank_row from public.poykee_bank_accounts where currency=o.currency and enabled for share;
      if not found then return jsonb_build_object('code','forbidden'); end if;
      update public.poykee_orders set method='bank_transfer',bank_details=bank_row.details,status='awaiting_transfer' where id=o.id;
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

revoke all on function public.poykee_valid_bank_details(jsonb),public.poykee_catalogue_basis(text[]),
  public.poykee_save_bank_account(uuid,text,text,integer,jsonb,boolean),public.poykee_disable_bank_account(uuid,text,integer),
  public.poykee_request_catalogue_purchase(uuid,text[],integer) from public,anon,authenticated,service_role;
grant execute on function public.poykee_save_bank_account(uuid,text,text,integer,jsonb,boolean),
  public.poykee_disable_bank_account(uuid,text,integer),
  public.poykee_request_catalogue_purchase(uuid,text[],integer) to service_role;
commit;
