# Poykee — phase 6: immutable negotiated payment orders

**Phase 7 update:** see LOCAL_UNIFIED_CHECKOUT.md for the current shared catalogue-purchase flow and admin-managed bank accounts, which supersede the legacy environment bank JSON and phase-6-only activation details.

Local development only. No production changes, real customer accounts,
credentials, bank details, SQL execution, PayPal API calls, charges, messages,
marketplace listings or product stock were changed. No paid services used.

## Flow
1. Buyer accepts a provisional quote through the existing negotiation portal.
   The approved artwork-only amount and currency are retained in the session.
2. Buyer saves delivery details, privately scoped to their authenticated account.
3. Administrator confirms physical availability and no other-marketplace sale or
   pending checkout, enters shipping and any Poykee-collected taxes/duties
   explicitly (including zero if applicable), and checks the immutable address
   revision. This creates ONE immutable order from the recorded negotiated
   amount; never from the public product price or a buyer-supplied total.
4. The transaction reserves each exact unique physical artwork and sets the
   local catalogue inventory to 0. A physical stock hold and unique order
   identity prevent overlapping negotiated checkout orders. Only a confirmed
   payment changes local stock status to sold / unpublishes the local product.
   No marketplace listings are changed; those require a separate safe process.
5. Buyer sees the artwork, shipping, tax breakdown, exact total, currency and
   unique compact payment reference. No amount is editable in the payment UI.
   - PayPal: eligible retail or trade account, configured provider for that
     currency. Server creates/captures the unique stored order and verifies the
     merchant, address, reference, currency, amount and complete final capture
     before marking paid. Stable create/capture idempotency keys, bounded
     retries, and verify-before-capture prevent repeat charges in this flow.
     In uncertain states retain hold and reconcile; no additional charge.
   - Bank transfer: only confirmed active trade accounts; enforced in the
     interface, API and SQL. A configured USD or EUR beneficiary is selected
     based on the fixed order currency (no FX). Bank instructions are
     snapshotted privately only after the buyer selects bank transfer.
     Amount and reference are displayed, status awaiting transfer.
     Admin confirms actual full cleared bank amount, same currency, and unique
     bank transaction reference after matching the order reference. No receipt,
     promise or buyer click can mark paid. Partial, overpayment or wrong
     currency remains pending for personal reconciliation.
6. Owner sees status in /poykee-admin/trade/orders and in the negotiation admin
   detail. Buyer sees status in their /negotiation/[id] thread.
   The buyer may not switch method after selection (prevents double payment).
   An untouched order can be cancelled; bank order cancellation requires
   explicit confirmation of no transfer in progress and the bank account checked.
   If funds arrive after cancellation, record exact late bank payment as
   paid_review, never automatically sell released stock. A PayPal payment with
   uncertain outcome cannot automatically release the hold. Administrator can
   verify an already-captured PayPal order without initiating a capture.
   If the physical work changed/sold externally despite a verified hold, the
   receipt is recorded as paid_review; do not fulfil/charge again.

## Activation: deliberately blocked until tested
Requires phase 3–5 flags/schema and verified physical inventory. The old
direct-price PayPal flow has no durable order journal or shared hold. **Until it
is unified with the new transaction model, do not run both payment flows in
production simultaneously.** The new feature requires an explicit
POYKEE_LEGACY_CHECKOUT_PAUSED=true, after verifying there are no pending or
in-flight legacy PayPal approvals/captures. That flag pauses legacy direct
create/capture requests and removes the old checkout button. It is OFF by
default; existing site behaviour is unchanged. Unifying the two flows for
normal direct-priced purchases is a separate pre-launch step.

- POYKEE_NEGOTIATED_CHECKOUT_ENABLED=true (default false; requires legacy pause
  + verified stock + negotiation writes enabled).
- POYKEE_NEGOTIATED_PAYPAL_MODE=sandbox (or live only after explicit approval)
- POYKEE_NEGOTIATED_PAYPAL_CLIENT_ID, POYKEE_NEGOTIATED_PAYPAL_CLIENT_SECRET,
  POYKEE_NEGOTIATED_PAYPAL_MERCHANT_ID, server configuration. Use sandbox
  credentials in staging. The public client ID alone is exposed to the SDK.
- POYKEE_NEGOTIATED_PAYPAL_LIVE_APPROVED=true is an additional explicit live
  switch, default false.
- POYKEE_BANK_USD_DETAILS and/or POYKEE_BANK_EUR_DETAILS: provide only via secure
  server environment configuration, not committed code, public assets or chat.
  Each is a JSON object with string fields beneficiary, bank, account (IBAN
  or bank account identifier), swift, routing (at least one of the last two
  must be configured). Actual beneficiary account country and currency
  instructions must be chosen and verified by the owner; no default or
  invented account details. Without configuration the method is unavailable.
- POYKEE_TRADE_ORIGIN exact trusted HTTPS origin for POST actions.
- 72-hour payment initiation window is a provisional implementation decision.
  Do not release a reservation simply because time passed, especially during
  a bank transfer or uncertain PayPal payment. Record late verified funds.
  No automatic refund, invoice email, shipping charge estimator, tax calculator,
  real bank feed, payment webhook or marketplace sale synchronisation yet.
  Production requires verified PayPal webhooks/reconciliation and safe
  asynchronous failure recovery (manual admin verification is implemented).
  Pending PayPal creation that cannot be bound after the bounded safe retry
  window requires manual reconciliation, not a new charge.

## SQL and security
Draft supabase/drafts/20261227_negotiated_checkout.sql. All writes restricted
to transaction RPCs via service role; no direct anonymous/authenticated access.
Admin actions are additionally gated by verified administrator role.
Order identity/currency/amount/delivery immutable after issue through portal;
physical rows locked in a stable order. Verify actual Supabase product schema,
RLS, SQL function ownership, constraints, concurrency, actual capture response
shape, and failure recovery in an isolated environment before production.

PayPal API reference consulted:
https://developer.paypal.com/api/orders/v2
https://developer.paypal.com/checkout/integrate/
https://developer.paypal.com/api/orders/v2/definitions/purchase_unit
No request to a payment provider was actually performed.

## Verification
58 dependency-free Node tests passed (47 previous + 11 checkout tests).
8 non-JSX TypeScript files parsed via Node type stripping. This is not a full
typecheck or browser/device test. PostgreSQL and Next.js dependencies are not
available in this restored scratch environment; real PostgreSQL and PayPal
sandbox tests were NOT executed. A guarded synthetic integration SQL script
is prepared at tests/negotiated-checkout-db.integration.sql.

After dependencies are restored, run full tsc, Next build, prior fixture suite,
isolated database test, PayPal sandbox tests (including delayed/pending capture,
timeout/retry, wrong address, refund/reconciliation, concurrency), and mobile/
tablet visual review. SQL test requires an empty disposable local database:
```bash
node --test tests/*.test.mjs
createdb poykee_negotiation_test_checkout
psql -X -v ON_ERROR_STOP=1 -d poykee_negotiation_test_checkout -f tests/negotiated-checkout-db.integration.sql
dropdb poykee_negotiation_test_checkout
npx tsc --noEmit
```
Never run these against production or a real customer's database.
