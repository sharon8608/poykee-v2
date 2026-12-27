-- DRAFT ONLY; REVIEW EXISTING GRANTS, COLUMN PRIVILEGES, RLS, INTEGRATIONS
-- AND MAINTENANCE SCRIPTS BEFORE APPLYING TO A STAGING DATABASE.
-- The new admin code uses a verified-role, server-only service client.
-- After staging verification, this removes direct browser write access while
-- leaving all existing SELECT permissions unchanged.
begin;
revoke insert, update, delete, truncate on table public.products from public,anon,authenticated;
-- Do not automatically alter RLS or SELECT policies; inspect them separately.
commit;
