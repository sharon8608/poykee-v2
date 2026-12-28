# Phase 7 — Common checkout, professional bank accounts and cross-channel review
Local development only. No production deployment, database migration, real
payment, bank configuration, eBay/Etsy operation, message or stock modification.

## What is implemented
- A catalogue-price purchase request (initially USD, approved retail/trade
  accounts only) goes through the same private session, delivery confirmation,
  immutable payment order, unique physical hold and settlement flow as a
  negotiated quote. The server—not the browser—recomputes the current listed
  subtotal. The submitted display amount is a stale-price guard, not authority.
  The catalogue price must still match at order issue, including physical identity,
  same-currency configured minimum if any, exact unique inventory and fresh
  verification. Missing floors do not prevent a purchase at public price.
  It is deliberately not instant guest checkout: an administrator confirms
  shipping, taxes, physical and external-platform availability, then issues
  the payable order. Existing matching purchase/negotiation is reopened rather
  than duplicated or overwritten. There is no guest account signup flow yet.
- Bank account configuration: /poykee-admin/trade/bank (admin only).
  Separate USD and EUR accounts; country, beneficiary, bank name, account/IBAN,
  SWIFT/BIC, applicable routing, bank address and optional beneficiary address. Validated structural fields, explicit
  activation/verification, version-checked changes, masked account summary,
  no default account. Actual details must be verified by the owner; no
  assumption that the merchant is French or Israeli for a given payment.
  Order step copies the configured account for the currency transactionally
  only on authorized trade choice. Retail or client-supplied bank details
  cannot be accepted. A private, no-store endpoint reveals an immutable snapshot
  only when the approved professional owns an active, unexpired bank payment
  request and explicitly opens the instructions. No bank details are serialized
  in the general order payload. Existing payment instructions are held unchanged after
  replacement/disable; verified full cleared amount must be confirmed manually.
  Configuration is restricted by server admin auth, service-only RPC and RLS;
  not an encryption-at-rest implementation. Do not put bank information in
  source code, logs, chat, sample data or a public bucket.
- /poykee-admin/trade/stock has an offline reconciliation preview. Supply one
  JSON object: registry (phase 4 stock record rows), mappings (channel,
  listing_id, stock_ref, product_id), observations (channel, listing_id, status,
  observed_at, evidence_ref). Lowercase channels ebay/etsy/poykee. Explicit
  IDs only; one observation per known listing, status active/sold/reserved/
  inactive/unknown with real ISO timestamps and evidence. Duplicate/conflicting
  IDs and bad dates stop the preview. Known sales/reservations are blocking
  findings; missing/stale/inactive/unknown observations require review. No
  conflict found means only that the supplied evidence showed none, not that
  the stock is available, that coverage is complete, or that a sale may proceed.
  Interface reads the file in the browser only, exports a local review JSON,
  never writes to any database or marketplace. Real imports and verified
  mapping from the stock project remain to be integrated.
- Responsive forms and cards use the existing site's breakpoints and touch-sized
  controls. Desktop/mobile/tablet rendering of phase 7 still needs testing.

## Activation / migration order
Use a fresh disposable database first. Existing drafts (trade portal, product
write hardening on actual schema when applicable, verified stock, negotiation,
negotiated checkout), followed by 20261227_bank_configuration_only.sql and
20261228_private_bank_addresses.sql, before 20261227_unified_checkout_and_bank.sql. The added
purchase_kind column is required before deploying this application's negotiation
pages. Do not enable feature flags or change the real schema until staging,
cross-channel checks and cutover have been verified.

- Existing legacy guest checkout remains unchanged by default. Do not run it
  concurrently with the shared hold flow. Drain outstanding legacy approvals/
  captures before explicitly setting POYKEE_LEGACY_CHECKOUT_PAUSED=true.
- POYKEE_NEGOTIATED_CHECKOUT_ENABLED=true plus all prerequisites listed in
  LOCAL_NEGOTIATED_CHECKOUT.md only in isolated staging first.
- POYKEE_CATALOGUE_CHECKOUT_ENABLED=true adds approved-account listed-price
  purchase requests only when negotiated checkout is also enabled.
- POYKEE_BANK_SETTINGS_ENABLED=true exposes bank settings and the bank payment
  option for the specific enabled currencies. Replaces phase-6 environment
  JSON account settings: those variables are no longer read, no fallback.
  Enter actual, independently verified banking details directly in admin only.
- PayPal sandbox before any live configuration. A shared local hold does not
  automatically reserve or unpublish external marketplace listings.

## Verification
68 pure Node tests passed on this checkpoint, including four bank/direct price
tests and six offline cross-channel review tests. Non-JSX TypeScript syntax
parsed for 11 changed/core modules. Tests are synthetic and not live payments.
tests/unified-checkout-db.integration.sql includes previous phase fixtures and
asserts restricted permissions, fixed catalogue amount, shared hold conflict,
trade-only bank selection, server-configured snapshot, revision conflicts,
replacement/disable and PayPal selection. Execute only with psql on a fresh
throwaway local database named poykee_negotiation_test_<suffix>.
PostgreSQL is unavailable in this execution environment, so SQL NOT run.
Next.js installation is unavailable: prior node_modules is a dangling local
symlink. No new build, typecheck, or browser tests were performed.

## Remaining before production
1. Complete and verify France/Israel stock and explicit eBay/Etsy/Poykee
   ID mapping; import verified list only. Design safe marketplace status
   refresh from available authorized exports, pending sale reconciliation
   and human-approved delisting; until confirmed keep manual external checks.
2. Run actual disposable SQL/concurrency tests, Next.js build and responsive
   checkout end-to-end; test PayPal sandbox, secure webhook(s)/reconciliation,
   refund/expiry and failure-recovery process. Validate bank transfer workflow
   with selected real beneficiary details independently; no real charge.
3. Decide guest checkout and buyer account onboarding; reduce manual friction
   only once inventory, tax/shipping and marketplace holds are reliable.
4. Enrich art answers only from verified inventory fields (dimensions,
   technique, signature, condition, attribution, photos) and matching criteria.
5. Owner-approved professional saved preferences/matching alerts; no unsolicited
   messages or automated outreach. Review consent and sender setup before sending.
6. Verify Vercel/environment configuration and deploy only with the owner's
   approval after above checks and stock readiness.

## Preview branch safety (2026-12-27)
A Vercel Preview deployment/phase7-preview branch has additional safeguards:
legacy live PayPal checkout is disabled; negotiated PayPal permits sandbox
only; Etsy API calls are blocked; protected pages/any API are locked pending
explicit staging approval. Mutation flags also require that approval.
To unlock a Preview, enable Vercel system environment variables, configure
a SEPARATE test Supabase URL, anon and service keys exclusively for Preview,
set POYKEE_PREVIEW_SUPABASE_URL to that exact verified test-project URL, and
only then POYKEE_PREVIEW_STAGING_APPROVED=true. Never point either URL to
production; matching URLs do not prove database isolation, and key identity
must be independently verified. Use synthetic test users and banking data.
Keep all write flags false until SQL tests pass. No preview Etsy or real
PayPal payments. Do not promote this branch without explicit approval.
