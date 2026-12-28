-- Add optional validated addresses without replacing saved accounts or enabling payments.
begin;
create or replace function public.poykee_valid_bank_details(d jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
begin
  if d is null or jsonb_typeof(d)<>'object' then return false; end if;
  return (d ?& array['beneficiary','bank','account','swift','routing'])
    and not exists(select 1 from jsonb_object_keys(d) k where k not in ('beneficiary','bank','account','swift','routing','network','account_type','bank_address','beneficiary_address'))
    and not exists(select 1 from jsonb_each(d) e where jsonb_typeof(e.value)<>'string'
      or char_length(e.value#>>'{}')>case when e.key in ('bank_address','beneficiary_address') then 300 else 120 end or (e.value#>>'{}')~'[[:cntrl:]]')
    and (not (d ? 'bank_address') or trim(d->>'bank_address')<>'')
    and (not (d ? 'beneficiary_address') or trim(d->>'beneficiary_address')<>'')
    and coalesce(trim(d->>'beneficiary'),'')<>'' and coalesce(trim(d->>'bank'),'')<>''
    and coalesce(d->>'account','')~'^[A-Za-z0-9 -]{4,60}$'
    and char_length(regexp_replace(coalesce(d->>'account',''),'[ -]','','g'))>=4
    and (d->>'swift'='' or d->>'swift'~'^[A-Z0-9]{8}([A-Z0-9]{3})?$')
    and char_length(d->>'routing')<=60
    and (trim(d->>'swift')<>'' or trim(d->>'routing')<>'' or d->>'network'='SEPA')
    and (not (d ? 'network') or d->>'network' in ('ACH','SEPA','SWIFT','Other'))
    and (not (d ? 'account_type') or d->>'account_type' in ('Checking','Savings','Other'))
    and (d->>'network' is distinct from 'ACH' or d->>'routing'~'^[0-9]{9}$')
    and (d->>'network' is distinct from 'SWIFT' or trim(d->>'swift')<>'')
    and (d->>'network' is distinct from 'SEPA' or upper(replace(d->>'account',' ',''))~'^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$');
end; $$;

-- Existing rows without addresses remain valid. Address-only updates preserve
-- all other fields and protect against concurrent account replacement.
create function public.poykee_update_bank_addresses(p_admin uuid,p_currency text,p_revision integer,p_bank_address text,p_beneficiary_address text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare current_row public.poykee_bank_accounts%rowtype; new_details jsonb;
begin
  if p_admin is null then return jsonb_build_object('code','forbidden'); end if;
  if p_currency is null or p_currency not in ('USD','EUR') or p_revision is null or p_revision not between 1 and 1000000
    or p_bank_address is null or trim(p_bank_address)='' or char_length(p_bank_address)>300 or p_bank_address~'[[:cntrl:]]'
    or (p_beneficiary_address is not null and (trim(p_beneficiary_address)='' or char_length(p_beneficiary_address)>300 or p_beneficiary_address~'[[:cntrl:]]')) then
    return jsonb_build_object('code','invalid');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('poykee-bank-'||p_currency,7719));
  select * into current_row from public.poykee_bank_accounts where currency=p_currency for update;
  if not found or current_row.revision<>p_revision then return jsonb_build_object('code','conflict'); end if;
  new_details:=current_row.details||jsonb_build_object('bank_address',trim(p_bank_address));
  if p_beneficiary_address is not null then new_details:=new_details||jsonb_build_object('beneficiary_address',trim(p_beneficiary_address)); end if;
  if public.poykee_valid_bank_details(new_details) is not true then return jsonb_build_object('code','invalid'); end if;
  update public.poykee_bank_accounts set details=new_details,revision=revision+1,updated_by=p_admin,updated_at=now()
    where currency=p_currency and revision=p_revision;
  if not found then return jsonb_build_object('code','conflict'); end if;
  return jsonb_build_object('code','ok');
end; $$;
revoke all on function public.poykee_update_bank_addresses(uuid,text,integer,text,text) from public,anon,authenticated,service_role;
grant execute on function public.poykee_update_bank_addresses(uuid,text,integer,text,text) to service_role;
commit;
