-- DRAFT ONLY. Requires the phase 3/4 tables and verified physical inventory.
-- No rows, prices, permissions, or production data have been changed.
begin;

create table public.poykee_negotiation_policies (
  profile text primary key check(profile in ('retail','trade')),
  enabled boolean not null default false,
  auto_quote boolean not null default false check(not auto_quote or enabled),
  single_bps integer[] not null,
  lot_bps integer[] not null,
  updated_at timestamptz not null default now(),
  updated_by uuid not null references auth.users(id),
  check(cardinality(single_bps) between 1 and 3 and cardinality(lot_bps) between 1 and 3)
);

create table public.poykee_negotiations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  profile text not null check(profile in ('retail','trade')),
  item_ids text[] not null check(cardinality(item_ids) between 1 and 12),
  currency text not null check(currency in ('USD','EUR')),
  status text not null check(status in ('countered','review','quote','proceed','closed')),
  revision integer not null default 0 check(revision>=0),
  -- Private immutable negotiation basis (physical reference & listing price).
  basis jsonb,
  policy_version timestamptz,
  quote_cents integer check(quote_cents between 1 and 100000000),
  quote_expires_at timestamptz,
  reviewed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id,item_ids)
);
create index poykee_negotiations_owner_updated on public.poykee_negotiations(owner_id,updated_at desc);
create index poykee_negotiations_status_updated on public.poykee_negotiations(status,updated_at desc);
create index poykee_negotiations_items on public.poykee_negotiations using gin(item_ids);

create table public.poykee_negotiation_turns (
  session_id uuid not null references public.poykee_negotiations(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  request_key uuid not null,
  sequence integer not null check(sequence between 1 and 4),
  offer_cents integer not null check(offer_cents between 1 and 100000000),
  reply text not null check(reply in ('countered','review','quote')),
  counter_cents integer check(counter_cents between 1 and 100000000),
  created_at timestamptz not null default now(),
  primary key(session_id,sequence),
  unique(owner_id,request_key),
  check((reply in ('countered','quote'))=(counter_cents is not null))
);
create index poykee_negotiation_turns_owner_created on public.poykee_negotiation_turns(owner_id,created_at desc);

alter table public.poykee_negotiation_policies enable row level security;
alter table public.poykee_negotiations enable row level security;
alter table public.poykee_negotiation_turns enable row level security;
revoke all on public.poykee_negotiation_policies,public.poykee_negotiations,public.poykee_negotiation_turns from public,anon,authenticated,service_role;
grant select,insert,update on public.poykee_negotiation_policies to service_role;
grant select on public.poykee_negotiations,public.poykee_negotiation_turns to service_role;
-- All session mutations must pass the restricted transactional functions below.

create function public.poykee_valid_ladder(a integer[]) returns boolean
language sql immutable set search_path='' as $$
  select coalesce(cardinality(a) between 1 and 3 and array_lower(a,1)=1 and
    not exists(select 1 from unnest(a) with ordinality as x(v,i)
      where v is null or v<0 or v>9000 or (i>1 and v<=a[(i-1)::int])),false);
$$;
alter table public.poykee_negotiation_policies add check(public.poykee_valid_ladder(single_bps) and public.poykee_valid_ladder(lot_bps));

-- PRIVATE helper. Use the exact current published product, verified physical
-- identity, and same-currency configured floor for every work. No FX or guess.
create function public.poykee_negotiation_basis(ids text[],currency_code text)
returns table(list_cents bigint,floor_cents bigint,basis jsonb,ready boolean)
language plpgsql set search_path='' as $$
begin
  -- Shared locks prevent price, verification or minimum changes while deciding.
  perform p.id from public.products p where p.id::text=any(ids) order by p.id for share;
  perform s.stock_ref from public.poykee_verified_stock s where s.product_id=any(ids) order by s.stock_ref for share;
  perform f.product_id from public.poykee_trade_price_floors f where f.product_id=any(ids) order by f.product_id for share;
  return query
    select coalesce(sum(round(p.price::numeric*100)),0)::bigint,
      coalesce(sum(f.floor_cents),0)::bigint,
      jsonb_agg(jsonb_build_array(r.id,p.price::numeric,s.stock_ref) order by r.id),
      count(*)=cardinality(ids) and count(*) filter(where
        p.id is not null and p.published is true and p.inventory>0 and p.price::numeric between .01 and 1000000
        and coalesce(p.image_url,'')<>'' and s.status='available'
        and s.checked_at between now()-interval '24 hours' and now()
        and s.first_verified_at is not null and s.first_verified_at<=s.checked_at
        and s.catalog_linked_at is not null and s.catalog_linked_at<=now()
        and char_length(trim(s.evidence_ref))>0
        and f.currency=currency_code and f.floor_cents between 1 and 100000000)=cardinality(ids)
    from unnest(ids) r(id)
    left join public.products p on p.id::text=r.id
    left join public.poykee_verified_stock s on s.product_id=r.id
    left join public.poykee_trade_price_floors f on f.product_id=r.id;
end; $$;

-- Only confirmed, explicitly enabled accounts. No public signup or user_metadata trust.
create function public.poykee_negotiation_profile(actor uuid) returns text
language sql stable set search_path='' as $$
  select case
    when u.raw_app_meta_data->>'poykee_role'='trade' and u.raw_app_meta_data->'poykee_trade_active'='true'::jsonb then 'trade'
    when u.raw_app_meta_data->>'poykee_role'='buyer' and u.raw_app_meta_data->'poykee_buyer_active'='true'::jsonb then 'retail'
    else null end
  from auth.users u where u.id=actor and u.email_confirmed_at is not null and coalesce(u.email,'')<>'';
$$;

create function public.poykee_submit_negotiation(
  p_owner uuid,p_key uuid,p_session uuid,p_revision integer,p_ids text[],
  p_currency text,p_offer integer,p_auto boolean,p_auto_quote boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor_profile text;
  selected_ids text[];
  session_row public.poykee_negotiations%rowtype;
  previous_turn public.poykee_negotiation_turns%rowtype;
  replay public.poykee_negotiation_turns%rowtype;
  policy public.poykee_negotiation_policies%rowtype;
  current_basis record;
  ladder integer[];
  step integer;
  target bigint;
  proposed integer;
  outcome text:='review';
  work text;
  work_attempts bigint;
  quota_ok boolean:=true;
begin
  actor_profile:=public.poykee_negotiation_profile(p_owner);
  if actor_profile is null then return jsonb_build_object('code','forbidden'); end if;
  if p_key is null or p_revision is null or p_revision<0 or p_currency is null or p_currency not in ('USD','EUR')
    or p_offer is null or p_offer not between 1 and 100000000 or p_ids is null
    or cardinality(p_ids) not between 1 and 12 or exists(select 1 from unnest(p_ids) x where x is null or x!~'^[A-Za-z0-9_-]{1,100}$')
    then return jsonb_build_object('code','invalid'); end if;
  select array_agg(distinct x order by x) into selected_ids from unnest(p_ids) x;
  if cardinality(selected_ids)<>cardinality(p_ids) then return jsonb_build_object('code','invalid'); end if;
  -- Serialize all attempts for an owner, including overlapping lots and replay.
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text,576219));
  select * into replay from public.poykee_negotiation_turns where owner_id=p_owner and request_key=p_key;
  if found then
    select * into session_row from public.poykee_negotiations where id=replay.session_id and owner_id=p_owner;
    if session_row.profile<>actor_profile or session_row.item_ids<>selected_ids or session_row.currency<>p_currency or replay.offer_cents<>p_offer
      or (p_session is not null and p_session<>session_row.id) or replay.sequence<>p_revision+1 then
      return jsonb_build_object('code','conflict');
    end if;
    return jsonb_build_object('code','ok','id',session_row.id);
  end if;
  if (select count(*) from public.poykee_negotiation_turns where owner_id=p_owner and created_at>=now()-interval '24 hours')>=12
    then return jsonb_build_object('code','rate_limit'); end if;
  if p_session is not null then
    select * into session_row from public.poykee_negotiations where id=p_session and owner_id=p_owner for update;
    if not found then return jsonb_build_object('code','not_found'); end if;
    if session_row.item_ids<>selected_ids or session_row.profile<>actor_profile or session_row.currency<>p_currency
      or session_row.status<>'countered' or session_row.revision<>p_revision
      then return jsonb_build_object('code','conflict'); end if;
    select * into previous_turn from public.poykee_negotiation_turns where session_id=session_row.id order by sequence desc limit 1;
    if not found or p_offer<=previous_turn.offer_cents then return jsonb_build_object('code','increase_offer'); end if;
    step:=previous_turn.sequence+1;
    if step>4 then return jsonb_build_object('code','conflict'); end if;
  else
    if p_revision<>0 then return jsonb_build_object('code','conflict'); end if;
    select * into session_row from public.poykee_negotiations where owner_id=p_owner and item_ids=selected_ids for update;
    if found then
      if session_row.profile<>actor_profile then return jsonb_build_object('code','conflict'); end if;
      return jsonb_build_object('code','existing','id',session_row.id);
    end if;
    step:=1;
  end if;
  -- A buyer cannot reset the ladder by adding/removing another artwork.
  foreach work in array selected_ids loop
    select count(*) into work_attempts from public.poykee_negotiation_turns t
      join public.poykee_negotiations n on n.id=t.session_id
      where t.owner_id=p_owner and t.created_at>=now()-interval '30 days' and n.item_ids @> array[work];
    if work_attempts>=4 then quota_ok:=false; end if;
  end loop;
  select * into policy from public.poykee_negotiation_policies where profile=actor_profile for share;
  select * into current_basis from public.poykee_negotiation_basis(selected_ids,p_currency);
  ladder:=case when cardinality(selected_ids)=1 then policy.single_bps else policy.lot_bps end;
  if p_auto is true and policy.enabled is true and p_currency='USD' and current_basis.ready is true
    and current_basis.list_cents between 1 and 100000000 and current_basis.floor_cents between 1 and 100000000
    and quota_ok and public.poykee_valid_ladder(ladder) and step<=cardinality(ladder)+1
    and (p_session is null or (session_row.basis=current_basis.basis and session_row.policy_version=policy.updated_at))
    then
    -- Fixed approved discount from public price; round UP, never derive a
    -- counter from a secret floor. Never offer more than public list.
    if step<=cardinality(ladder) then
      target:=least(current_basis.list_cents,
        ceil(ceil(current_basis.list_cents::numeric*(10000-ladder[step])/10000)/500)*500)::bigint;
    else target:=previous_turn.counter_cents; end if;
    if target>=current_basis.floor_cents
      and (previous_turn.counter_cents is null or target<=previous_turn.counter_cents) then
      if p_offer>=target and p_offer<=current_basis.list_cents and p_auto_quote is true and policy.auto_quote is true then
        outcome:='quote';proposed:=p_offer;
      elsif p_offer<target and step<=cardinality(ladder) then
        outcome:='countered';proposed:=target::integer;
      end if;
    end if;
  end if;
  -- Optional owner-enabled provisional quote, not a contract/order. Other
  -- offers, missing data, changed terms and exhausted rounds go to review.
  if p_session is null then
    insert into public.poykee_negotiations(owner_id,profile,item_ids,currency,status,revision,basis,policy_version,quote_cents,quote_expires_at)
    values(p_owner,actor_profile,selected_ids,p_currency,outcome,1,current_basis.basis,policy.updated_at,
      case when outcome='quote' then proposed end,case when outcome='quote' then now()+interval '24 hours' end)
    returning * into session_row;
  else
    update public.poykee_negotiations set status=outcome,revision=revision+1,updated_at=now(),
      quote_cents=case when outcome='quote' then proposed end,quote_expires_at=case when outcome='quote' then now()+interval '24 hours' end
    where id=session_row.id returning * into session_row;
  end if;
  insert into public.poykee_negotiation_turns(session_id,owner_id,request_key,sequence,offer_cents,reply,counter_cents)
    values(session_row.id,p_owner,p_key,step,p_offer,outcome,proposed);
  return jsonb_build_object('code','ok','id',session_row.id);
end; $$;

-- A personal quote is explicitly approved by the administrator via the server.
-- Not a sale, payment, shipment, inventory reservation or automated message.
create function public.poykee_review_negotiation(
  p_admin uuid,p_session uuid,p_revision integer,p_action text,p_amount integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare n public.poykee_negotiations%rowtype; b record;
begin
  if not exists(select 1 from auth.users where id=p_admin and email_confirmed_at is not null)
    then return jsonb_build_object('code','forbidden'); end if;
  select * into n from public.poykee_negotiations where id=p_session for update;
  if not found then return jsonb_build_object('code','not_found'); end if;
  if n.revision is distinct from p_revision or n.status='closed' then return jsonb_build_object('code','conflict'); end if;
  if p_action='close' then
    update public.poykee_negotiations set status='closed',revision=revision+1,updated_at=now(),reviewed_by=p_admin where id=n.id;
  elsif p_action='quote' then
    if n.status='proceed' or p_amount is null or p_amount not between 1 and 100000000 then return jsonb_build_object('code','invalid'); end if;
    if public.poykee_negotiation_profile(n.owner_id) is distinct from n.profile then return jsonb_build_object('code','conflict'); end if;
    select * into b from public.poykee_negotiation_basis(n.item_ids,n.currency);
    if b.ready is not true or p_amount<b.floor_cents or (n.currency='USD' and p_amount>b.list_cents)
      then return jsonb_build_object('code','private_check_failed'); end if;
    update public.poykee_negotiations set status='quote',quote_cents=p_amount,quote_expires_at=now()+interval '24 hours',basis=b.basis,
      revision=revision+1,updated_at=now(),reviewed_by=p_admin where id=n.id;
  else return jsonb_build_object('code','invalid'); end if;
  return jsonb_build_object('code','ok','id',n.id);
end; $$;

create function public.poykee_proceed_negotiation(p_owner uuid,p_session uuid,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n public.poykee_negotiations%rowtype; b record;
begin
  select * into n from public.poykee_negotiations where id=p_session and owner_id=p_owner for update;
  if not found then return jsonb_build_object('code','not_found'); end if;
  if public.poykee_negotiation_profile(p_owner) is distinct from n.profile then return jsonb_build_object('code','forbidden'); end if;
  if n.status='proceed' then return jsonb_build_object('code','ok','id',n.id); end if;
  if n.status<>'quote' or n.revision is distinct from p_revision or n.quote_expires_at is null or n.quote_expires_at<=now()
    then return jsonb_build_object('code','conflict'); end if;
  select * into b from public.poykee_negotiation_basis(n.item_ids,n.currency);
  if b.ready is not true or n.basis is distinct from b.basis or n.quote_cents is null or n.quote_cents<b.floor_cents or (n.currency='USD' and n.quote_cents>b.list_cents)
    then return jsonb_build_object('code','conflict'); end if;
  update public.poykee_negotiations set status='proceed',revision=revision+1,updated_at=now() where id=n.id;
  return jsonb_build_object('code','ok','id',n.id);
end; $$;

revoke all on function public.poykee_valid_ladder(integer[]) from public,anon,authenticated;
grant execute on function public.poykee_valid_ladder(integer[]) to service_role;
revoke all on function public.poykee_negotiation_basis(text[],text),public.poykee_negotiation_profile(uuid) from public,anon,authenticated,service_role;
revoke all on function public.poykee_submit_negotiation(uuid,uuid,uuid,integer,text[],text,integer,boolean,boolean),
  public.poykee_review_negotiation(uuid,uuid,integer,text,integer),
  public.poykee_proceed_negotiation(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.poykee_submit_negotiation(uuid,uuid,uuid,integer,text[],text,integer,boolean,boolean),
  public.poykee_review_negotiation(uuid,uuid,integer,text,integer),
  public.poykee_proceed_negotiation(uuid,uuid,integer) to service_role;
commit;
