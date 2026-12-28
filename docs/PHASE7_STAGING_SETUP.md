# Poykee Phase 7 — staging configuration (no production changes)

The Vercel Preview branch phase7-preview is built. It deliberately blocks
writes, payment and marketplace operations until a separate test database is
verified. Never promote to production as part of staging setup.

1. Check GitHub Actions "Phase 7 disposable database integration". The
   workflow uses an ephemeral PostgreSQL container and fabricated data; it
   has no access to actual database keys, inventory, or payment accounts.
   Do not proceed on a failed integration check.
2. Create a separate Supabase project poykee-phase7-staging only if a free
   allocation is available. Otherwise stop and agree on a different test
   environment (do not upgrade, pause or delete an existing project).
3. Verify the new project's reference is not Poykee or Veriso production.
   Confirm it has no products, Poykee tables or auth users. Apply only to
   the confirmed staging project, in order:
   - supabase/staging/20261227_fresh_test_catalog.sql
   - supabase/drafts/20261227_trade_portal.sql
   - supabase/drafts/20261227_verified_stock_and_match_review.sql
   - supabase/drafts/20261227_negotiation.sql
   - supabase/drafts/20261227_negotiated_checkout.sql
   - supabase/drafts/20261227_bank_configuration_only.sql
   - supabase/drafts/20261228_private_bank_addresses.sql
   - supabase/drafts/20261227_unified_checkout_and_bank.sql

   The bootstrap is for an empty test project and refuses an existing
   product table, Poykee schema, or auth user. The production product write
   hardening draft is NOT necessary here: the bootstrap starts with RLS
   enabled and only service-role access. Production compatibility needs
   separate review.
4. In Vercel, scope environment variables to **Preview / phase7-preview**
   only. Preserve all Production values. Enable system environment
   variables so the Preview guard sees VERCEL_ENV / VERCEL_GIT_COMMIT_REF.
   - NEXT_PUBLIC_SUPABASE_URL = new staging Supabase HTTPS URL
   - POYKEE_PREVIEW_SUPABASE_URL = that same staging URL
   - NEXT_PUBLIC_SUPABASE_ANON_KEY = the staging public/anon key
   - SUPABASE_SECRET_KEY = staging secret/service-role key, server-only
   - POYKEE_PREVIEW_STAGING_APPROVED = false until isolation and migration
     checks pass
   - POYKEE_ADMIN_USER_IDS = actual verified *staging* administrator UUID,
     never the real shop user or a guessed UUID.
   - POYKEE_TRADE_ORIGIN = exact Preview origin used for the test
   - POYKEE_TRADE_PORTAL_ENABLED, POYKEE_TRADE_WRITES_ENABLED,
     POYKEE_VERIFIED_STOCK_ENABLED, POYKEE_NEGOTIATION_ENABLED,
     POYKEE_NEGOTIATION_WRITES_ENABLED, POYKEE_NEGOTIATION_AUTO_COUNTERS,
     POYKEE_NEGOTIATION_AUTO_QUOTES, POYKEE_NEGOTIATED_CHECKOUT_ENABLED,
     POYKEE_CATALOGUE_CHECKOUT_ENABLED, POYKEE_BANK_SETTINGS_ENABLED = false
     initially. Keep automated negotiation flags false until owner approves
     the synthetic min-price scenarios.
5. Create approved confirmed test accounts using Supabase Auth's supported
   admin workflow. Set trusted app_metadata roles precisely (trade active
   or buyer active); use a controlled test identity for admin. Seed only
   synthetic catalog rows, verified physical registry references, fictional
   price floors and fictional bank details. No actual stock, customer
   information, bank details, email invitations or marketplace writes.
6. Verify the URL and both keys are from the distinct, isolated staging
   project. Only now set POYKEE_PREVIEW_STAGING_APPROVED=true and deploy
   Preview (not Production). Enable the appropriate test-only flags after
   database validation. Never set live PayPal credentials in Preview.
   For sandbox only, set POYKEE_NEGOTIATED_PAYPAL_MODE=sandbox,
   POYKEE_NEGOTIATED_PAYPAL_CLIENT_ID, POYKEE_NEGOTIATED_PAYPAL_CLIENT_SECRET,
   POYKEE_NEGOTIATED_PAYPAL_MERCHANT_ID from a sandbox account, not real
   merchant credentials. Keep POYKEE_NEGOTIATED_PAYPAL_LIVE_APPROVED=false.
7. Test buyer/trade separation, admin confirmed delivery and charges, exact
   negotiated order total, shared physical hold, repeat requests, bank
   verification, and sandbox PayPal capture. Verify simultaneous order
   conflicts and responsive pages. No real money or external listing changes.

All credentials must be entered directly in approved service settings and
never included in this repository, chat, logs or documents. A successful
Preview build alone does not mean the database or checkout is functional.

## Free-plan limit: local-only fallback
If the hosted allocation is unavailable (Poykee and Veriso use the two existing
projects), leave both projects untouched. Do not upgrade or reuse either project.
The separate local Supabase Auth/REST workflow uses a new temporary CLI directory,
loopback-only Docker network and synthetic users, applies the same SQL drafts,
and stops/removes only the disposable instance on exit. No hosted project or
cloud keys are required. The official CLI and Docker must already be available
for a manual test, with PostgreSQL client and Node 22+:
```bash
bash tests/run-phase7-supabase-local.sh
```
GitHub Actions runs the equivalent in a standard hosted runner on phase7-preview.
Its output must be checked before calling the Auth/REST tests passed. These
tests do not run the Next.js browser checkout or actually invoke PayPal. Remote
Vercel Preview stays locked for protected checkout until a separately approved
staging database is available. Do not unlock it using either production URL.

## Full browser verification on the free local stack
The extended local Supabase workflow also installs the app from its checked-in
lockfile and a separately pinned Playwright browser on a standard hosted runner.
It uses no hosted project credentials. The browser permits only the local
application and Auth/REST origins. The workflow tests private minimum setup,
a rejected below-minimum quote, approved negotiated price, delivery charges,
fixed payment total, synthetic bank instructions for a professional, another
buyer's denial, a retail bank-payment denial, partial-payment rejection,
full cleared-amount acknowledgement, and synthetic sold inventory. It checks
horizontal fit on phone, tablet and desktop checkout sizes. PayPal credentials
are deliberately absent, so provider capture is not exercised. No production
deployment, emailing, real marketplace inventory updates or payment.

### PayPal completion notification (disabled unless explicitly configured)
The new `POST /api/paypal/webhook` receives completion notifications only.
It verifies the original event via PayPal's authenticated signature verification
API using the registered webhook ID, independently retrieves the provider order,
checks the merchant, exact amount/currency, shipping address, internal reference
and complete capture ID, then reuses the idempotent SQL settlement. It never
starts a capture, creates a new order, sends an email or changes marketplace
listings. Unknown verified order IDs are ignored (e.g. legacy checkout);
unverified or uncertain outcomes never settle. Pending, declined, refunded,
disputed and other events do not mark paid or release stock. Refunds and
disputes remain manual reconciliation tasks.
For a separate approved sandbox only, register the HTTPS endpoint for
`PAYMENT.CAPTURE.COMPLETED` in the sandbox app, set the server-only
`POYKEE_PAYPAL_WEBHOOK_ID`, then `POYKEE_PAYPAL_WEBHOOK_ENABLED=true`.
Both are additional to the sandbox credentials and existing checkout flags.
Keep this flag false until real Sandbox signature delivery and retries have
been tested. Do not use the public production URL or live credentials for tests.
PayPal documentation: https://developer.paypal.com/api/rest/webhooks/rest/
