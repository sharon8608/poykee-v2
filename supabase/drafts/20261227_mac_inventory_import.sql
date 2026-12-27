-- DRAFT ONLY. First install 20261227_verified_stock_and_match_review.sql in a
-- disposable database. No production migration or write flag is authorized.
-- The canonical catalogue and external listing rows are NEVER written here.
begin;
alter table public.poykee_verified_stock
  add column if not exists source_updated_at timestamptz,
  add column if not exists source_snapshot jsonb;
create table if not exists public.poykee_stock_import_events (
  id bigint generated always as identity primary key,
  stock_ref text not null references public.poykee_verified_stock(stock_ref),
  batch_digest text not null check(batch_digest ~ '^[a-f0-9]{64}$'),
  source_updated_at timestamptz not null,
  exported_at timestamptz not null,
  imported_at timestamptz not null default now(),
  imported_by uuid not null references auth.users(id),
  before_record jsonb,
  after_record jsonb not null,
  unique(batch_digest,stock_ref)
);
create index if not exists poykee_stock_import_events_ref_time on public.poykee_stock_import_events(stock_ref,imported_at desc);
alter table public.poykee_stock_import_events enable row level security;
revoke all on public.poykee_stock_import_events from public,anon,authenticated,service_role;
revoke all on public.poykee_verified_stock from public,anon,authenticated,service_role;
grant select,insert,update on public.poykee_verified_stock to service_role;
grant select,insert on public.poykee_stock_import_events to service_role;
grant usage on sequence public.poykee_stock_import_events_id_seq to service_role;
-- No SECURITY DEFINER: only the already privileged backend role can execute.
-- Atomic per approved batch, with locking and independent checks of identity,
-- source version and availability. A conflict rolls the whole transaction back.
create or replace function public.poykee_apply_mac_inventory(
  p_digest text,p_actor uuid,p_exported_at timestamptz,p_changes jsonb
) returns integer language plpgsql security invoker set search_path='' as $$
declare
  item jsonb; src jsonb; expected jsonb; obs jsonb; ref text; pid text; country text;
  state text; source_time timestamptz; physical_time timestamptz; checked timestamptz;
  first_verified timestamptz; linked timestamptz; previous public.poykee_verified_stock%rowtype;
  present boolean; n integer:=0; known_account text; channel text;
begin
  if p_digest is null or p_digest !~ '^[a-f0-9]{64}$' or p_actor is null or p_exported_at is null
    or p_exported_at>now() or jsonb_typeof(p_changes) is distinct from 'array' then
    raise exception 'Invalid inventory approval';
  end if;
  if jsonb_array_length(p_changes) not between 1 and 10000 then raise exception 'Invalid import size'; end if;
  -- One short transaction, no external network. Prevent concurrent writes to
  -- the four internal identity sources while checking and recording the import.
  perform pg_catalog.pg_advisory_xact_lock(712124,1);
  lock table public.poykee_verified_stock in share row exclusive mode;
  lock table public.products,public.product_metadata,public.marketplace_listings in share mode;
  if exists(select 1 from public.poykee_stock_import_events where batch_digest=p_digest) then
    raise exception 'Batch already processed; simulate again';
  end if;
  if (select count(distinct v->>'ref') from jsonb_array_elements(p_changes) v)<>jsonb_array_length(p_changes) then
    raise exception 'Duplicate reference';
  end if;
  for item in select value from jsonb_array_elements(p_changes) loop
    src:=item->'snapshot'; expected:=item->'prior'; ref:=item->>'ref';
    pid:=nullif(src->>'productId',''); country:=src->>'location';state:=src->>'status';
    source_time:=(item->>'sourceUpdatedAt')::timestamptz;
    physical_time:=(src->>'physicalCheckedAt')::timestamptz;
    if item->>'action' not in ('new','update') or ref is null or ref !~ '^[A-Z0-9_-]{1,100}$'
      or jsonb_typeof(src) is distinct from 'object' or jsonb_typeof(src->'observations') is distinct from 'array'
      or country is null or country not in ('FR','IL') or state is null or state not in ('available','reserved','sold','unverified')
      or source_time is null or source_time>p_exported_at or source_time>now()
      or coalesce(length(trim(src->>'identityProof')),0)=0
      or coalesce(length(trim(src->>'photoPath')),0)=0
      or coalesce(length(trim(src->>'storagePath')),0)=0
      or (state<>'unverified' and (physical_time is null or physical_time>source_time
          or coalesce(length(trim(src->>'physicalProof')),0)=0))
      or (state='available' and coalesce(trim(src->>'restrictions'),'')<>'')
      or (pid is not null and not exists(select 1 from public.products where id::text=pid))
      or coalesce(jsonb_array_length(item->'issues'),0)<>0 then
      raise exception 'Invalid source evidence';
    end if;
    select * into previous from public.poykee_verified_stock where stock_ref=ref for update;
    present:=found;
    if present then
      if item->>'action' is distinct from 'update' or jsonb_typeof(expected) is distinct from 'object'
        or previous.source_snapshot is distinct from expected->'source_snapshot'
        or previous.source_updated_at is distinct from (expected->>'source_updated_at')::timestamptz
        or previous.status is distinct from expected->>'status'
        or previous.product_id is distinct from expected->>'product_id'
        or previous.location is distinct from expected->>'location'
        or previous.checked_at is distinct from (expected->>'checked_at')::timestamptz
        or previous.first_verified_at is distinct from (expected->>'first_verified_at')::timestamptz
        or previous.catalog_linked_at is distinct from (expected->>'catalog_linked_at')::timestamptz
        or previous.evidence_ref is distinct from expected->>'evidence_ref'
        or previous.source_updated_at is null or previous.source_updated_at>=source_time
        or previous.location<>country
        or (previous.product_id is not null and previous.product_id is distinct from pid)
        or (previous.status in ('sold','reserved') and previous.status<>state)
        or (previous.status='available' and state='unverified')
        or (physical_time is not null and previous.source_snapshot->>'physicalCheckedAt' is not null
            and physical_time<(previous.source_snapshot->>'physicalCheckedAt')::timestamptz) then
        raise exception 'Stale preview or incompatible physical record';
      end if;
    elsif item->>'action' is distinct from 'new' or expected is distinct from 'null'::jsonb then
      raise exception 'Stale preview for new reference';
    end if;
    if exists(select 1 from public.poykee_verified_stock s where s.stock_ref<>ref and
        ((pid is not null and s.product_id=pid) or lower(s.source_snapshot->>'photoPath')=lower(src->>'photoPath')))
      or (state='available' and pid is not null and exists(select 1 from public.marketplace_listings l where l.product_id::text=pid and (l.status in ('sold','reserved') or l.quantity=0)))
      or exists(select 1 from public.product_metadata m join public.products p on p.id=m.product_id where
        (m.storage_country is not null or m.storage_reference ~* '^(IL-|FR-|ETSY-)' or m.storage_reference is distinct from p.sku) and (
        (m.storage_reference is not null and upper(replace(m.storage_reference,' ','-'))=ref and m.product_id::text is distinct from pid)
        or (m.product_id::text=pid and m.storage_reference is not null and upper(replace(m.storage_reference,' ','-'))<>ref))) then
      raise exception 'Physical identity collision';
    end if;
    for obs in select value from jsonb_array_elements(src->'observations') loop
      channel:=obs->>'channel';
      if channel is null or channel not in ('poykee','oldmasterart','europeanheritageart','etsy','ebay_unassigned') then raise exception 'Unknown channel'; end if;
      if channel='poykee' then
        if obs->>'listingId' is distinct from pid then raise exception 'Poykee identity mismatch'; end if;
        continue;
      end if;
      if obs->>'listingId' is null or obs->>'listingId' !~ '^\d{6,20}$' or coalesce(length(trim(obs->>'proof')),0)=0 then raise exception 'Listing proof missing'; end if;
      known_account:=case when channel='etsy' then '41337360' else channel end;
      if exists(select 1 from public.poykee_verified_stock s
        cross join lateral jsonb_array_elements(coalesce(s.source_snapshot->'observations','[]'::jsonb)) o
        where s.stock_ref<>ref and o->>'listingId'=obs->>'listingId' and
          ((channel='etsy' and o->>'channel'='etsy') or (channel<>'etsy' and o->>'channel' in ('oldmasterart','europeanheritageart','ebay_unassigned'))))
        or exists(select 1 from public.marketplace_listings l where l.listing_id=obs->>'listingId'
          and l.provider=case when channel='etsy' then 'etsy' else 'ebay' end
          and (channel='ebay_unassigned' or lower(l.account_id)=known_account)
          and ((l.product_id is not null and l.product_id::text is distinct from pid) or (state='available' and (l.status in ('sold','reserved') or l.quantity=0)))) then
        raise exception 'Marketplace identity collision';
      end if;
    end loop;
    checked:=case when state='unverified' then source_time else physical_time end;
    first_verified:=case when present and previous.first_verified_at is not null then previous.first_verified_at
      when state<>'unverified' then physical_time else null end;
    linked:=case when pid is null then null when present and previous.catalog_linked_at is not null then previous.catalog_linked_at else now() end;
    insert into public.poykee_verified_stock(stock_ref,product_id,location,status,checked_at,first_verified_at,catalog_linked_at,evidence_ref,source_updated_at,source_snapshot)
    values(ref,pid,country,state,checked,first_verified,linked,'mac:'||p_digest||':'||ref,source_time,src)
    on conflict(stock_ref) do update set product_id=excluded.product_id,location=excluded.location,
      status=excluded.status,checked_at=excluded.checked_at,first_verified_at=excluded.first_verified_at,
      catalog_linked_at=excluded.catalog_linked_at,evidence_ref=excluded.evidence_ref,
      source_updated_at=excluded.source_updated_at,source_snapshot=excluded.source_snapshot;
    insert into public.poykee_stock_import_events(stock_ref,batch_digest,source_updated_at,exported_at,imported_by,before_record,after_record)
      select ref,p_digest,source_time,p_exported_at,p_actor,case when present then to_jsonb(previous) else null end,to_jsonb(s)
      from public.poykee_verified_stock s where s.stock_ref=ref;
    n:=n+1;
  end loop;
  return n;
end $$;
revoke all on function public.poykee_apply_mac_inventory(text,uuid,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.poykee_apply_mac_inventory(text,uuid,timestamptz,jsonb) to service_role;
commit;
