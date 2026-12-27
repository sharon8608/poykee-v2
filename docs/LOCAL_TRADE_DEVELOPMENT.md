# Poykee — local trade portal development (phase 3)

Local-only continuation from GitHub branch `feature/poykee-art-concierge-v1`,
last published development commit `0080c40edd3cb80c31405880979605bb3eb09960`.
This phase was **not pushed or deployed**. Nothing was written to the actual
catalog/Supabase, no invitations or emails were sent and no price was changed.

## Completed
- Approved trade accounts using server-verified Supabase identities: trusted
  `app_metadata.poykee_role = "trade"` AND
  `app_metadata.poykee_trade_active = true`, with confirmed email. No signup.
- Administrator UUID allowlist (preferred) or pre-existing verified
  `POYKEE_ADMIN_EMAIL` fallback. All existing product admin queries/mutations
  require that role before the service client is created. Etsy helpers share
  the same role check; the proxy is an additional gate, not the sole check.
- Merchants create a request from the catalog selection, see only their own
  history, and can save/remove recurring search criteria. Notifications off.
- Admin reads requests, saves **private** quote drafts, records request status
  manually and maintains **private** product minimums. No outgoing quotes,
  negotiation acceptances, inventory confirmations or public price changes.
- API validates payload, scopes by verified user, validates selected work IDs
  against live published stock, copies public item snapshots on the server,
  rejects stale selections and deduplicates requests by owner + request key.
- Database and account features default OFF; private product minimums are
  unrelated to stock verification. No automatic discount or payment.

## Staging configuration — do not set in production yet
The following must be configured only in a staging project after approval:
- NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY
- SUPABASE_SECRET_KEY (server only)
- POYKEE_ADMIN_USER_IDS (comma-separated immutable Supabase user UUIDs; preferred)
- POYKEE_ADMIN_EMAIL (existing configuration, fallback only if no UUIDs)
- POYKEE_TRADE_PORTAL_ENABLED=true (default false)
- POYKEE_TRADE_WRITES_ENABLED=true (default false, requires portal flag)
- POYKEE_TRADE_ORIGIN (exact trusted HTTPS origin for production;
  explicit http://127.0.0.1:45784 for local fixtures)

Neither new SQL draft has been applied. SQL in `supabase/drafts/` is not an
automated migration. Audit existing product column grants, RLS, marketplace
integration users and scripts before revoking direct product writes;
verify administrator access using the current real login before any deployment.
The trade tables deny direct access to authenticated/anonymous browser clients;
the service-only DAL scopes merchant ownership on every operation.

## Repeatable synthetic tests
Node 24 is used for TypeScript test stripping. These commands must point to
the fixture only, never production. Local build uses the repository's regular
fonts; this sandbox used Next's mocked Google font download for compilation. For a network-isolated fixture build only, set `NEXT_FONT_GOOGLE_MOCKED_RESPONSES="$PWD/tests/font-fixture.cjs"`. Do not use it for a production build.
```bash
node --test tests/*.test.mjs
npx tsc --noEmit
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:45783 \
NEXT_PUBLIC_SUPABASE_ANON_KEY=fixture-anon-only \
npm run build -- --webpack
bash tests/run-trade-local.sh
```
`tests/trade-fixture.cjs` is a purely synthetic loopback HTTP server;
`tests/trade-http-smoke.py` tests the actual Next.js routes and progressive
enhancement Server Actions. The fake users are not real accounts. The script
does not call real Supabase, Vercel, Etsy, eBay, PayPal or an email provider.
Actual PostgreSQL/RLS migration behavior, real auth and visual/device testing
must still be verified in staging. The local fixture tests are not a full
production security audit.

## Next after the Vercel issue and inventory
1. Diagnose Vercel dashboard error before pushing/merging.
2. Run SQL in a separate staging Supabase project after reviewing grants.
3. Verify current admin access, approval/revocation of a test trade identity,
   complete device visual testing, and end-to-end staging quote flow.
4. Connect physical stock confirmations for Israel/France, use the private
   minima to support internal offer review, then approve the eventual
   negotiation/alert policy. No automatic quote or alert is active now.
