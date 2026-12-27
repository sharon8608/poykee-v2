# Poykee — phase 5: negotiation (local only)

## What is implemented
- Product detail and artwork selection pages can open the private offer portal.
  One artwork or selected lot (1–12 exact catalogue IDs). Account history,
  conversational offers and counters, review and 24-hour provisional quotes.
- Two separate explicitly approved identities:
  - professional: confirmed email, trusted app_metadata.poykee_role=trade AND
    app_metadata.poykee_trade_active=true;
  - individual: confirmed email, trusted app_metadata.poykee_role=buyer AND
    app_metadata.poykee_buyer_active=true.
  No open sign-up, no privilege escalation from user_metadata. A buyer account
  does not get the existing trade dashboard or saved-search functionality.
- Administrator: /poykee-admin/trade/negotiations, separate retail/trade rules,
  individual-artwork/lot discount ladders, up to 3 successive percentages.
  No real rule or discount is populated. Any example in the UI is an example.
  Admin can approve a 24-hour artwork-only provisional quote or close a
  negotiation. The portal shows a personal or automatically eligible quote
  to the owner only, never sends an external message.
- Optionally, and only with explicit owner policy AND environment approval,
  a qualifying USD offer receives a 24-hour provisional quote automatically.
  The buyer can request to proceed, but that is never a purchase, reservation,
  payment, order, shipping confirmation or change to a marketplace listing.
- EUR offers are reviewed manually, using configured EUR private minima.
  No currency conversion or assumed exchange rates.
- Shipping, customs/duties and taxes must be explicitly separate.
  Final fulfilment and order total always require a human.

## Pricing and anti-probing safety
The price algorithm is deterministic, using the public USD list total and a
fixed, owner-approved discount ladder, rounded upwards to the next $5 (capped
at the public total). This rounding is provisional, not a user-approved price
policy. No price is ever built from a private floor. Every selected work needs
one matching same-currency minimum and a recent physical confirmation (24h),
and every displayed counter must meet their combined floor and the public
price ladder. A changed catalogue price, physical mapping or policy causes
personal review. Missing, stale, reserved, sold, unverified, incomplete or
conflicting works are not eligible for automated proposals.
The buyer must increase their offer to advance. There are at most three
counter-proposal rounds and one final response. More rounds go to review.
One session per account + canonical selection; 4 automatic-eligible attempts
per account/work in a rolling 30-day window, including overlapping lots;
12 submitted offers per account/day. These limits are implementation defaults
pending owner approval. They reduce probing but cannot prevent every possible
multi-account abuse. Invitations/approval are intentionally required at launch.

Transactional PostgreSQL RPCs own the state changes, verify current stock
and floors under row locks, check trusted role and account ownership, prevent
stale revisions and key replay, and serialize attempts per account. Restricted
RPCs are callable only by the backend service role; the admin action additionally
requires the existing server-verified administrator allowlist. The backend
never returns private stock evidence, locations, price rules, or floor values
to buyer clients. Only a safe public response / history projection is returned.
A quote cannot be converted to a purchase request after expiry, changed
price/physical identity, withdrawn stock, or a now-insufficient private minimum.
The transaction does NOT reserve stock. The cross-marketplace stock
synchronisation project remains necessary in production.

## Configuration (do NOT activate in production yet)
All environment features are default OFF:
- POYKEE_VERIFIED_STOCK_ENABLED=true (phase 4 prerequisite)
- POYKEE_NEGOTIATION_ENABLED=true (portal)
- POYKEE_NEGOTIATION_WRITES_ENABLED=true (authenticated offer persistence)
- POYKEE_NEGOTIATION_AUTO_COUNTERS=true (global counter-proposal gate)
- POYKEE_NEGOTIATION_AUTO_QUOTES=true (global provisional quote gate, requires counters)
- POYKEE_TRADE_ORIGIN exact trusted site origin for POST protection.
In addition each retail/trade owner policy has separate enabled and auto_quote
checkboxes; no production policy was created and no discount values assumed.
When auto counters/quotes are disabled, submitted offers are personal-review
requests only. If the portal or write gates are off, no offer is submitted.

SQL draft: supabase/drafts/20261227_negotiation.sql. Apply only in a reviewed,
separate staging project AFTER phase 3 and 4 schema and data validation.
This migration intentionally contains no seeded discounts or real stock.
Ensure Supabase PostgreSQL functions are owned by the migration owner and
service role grants/RLS are verified, including actual product column types.
No production database, eBay, Etsy, PayPal, GitHub or Vercel changes performed.

## Local tests
47 Node tests passed: 35 previous and 12 negotiation tests (including thousands
of simulated pricing combinations). The tests exercise the pure reference
model, money parsing, permission roles and offer input boundary. The SQL
transaction is the authoritative writer, not the pure reference model.
Five changed non-JSX TypeScript files also passed Node type-stripping syntax
checks, which are NOT a complete typecheck.

The actual PostgreSQL transaction, concurrency, RLS and Next production build
are NOT yet verified in this environment. Dependencies from the previous
scratch directory were cleaned and PostgreSQL is not installed. There is a
prepared SQL integration test at tests/negotiation-db.integration.sql; it
refuses to run on a nonempty or wrongly named database. Use a disposable LOCAL
PostgreSQL instance (never a real Supabase database):
```bash
# Only after restoring dependencies / local postgres, on an isolated cluster:
node --test tests/*.test.mjs
createdb poykee_negotiation_test_local
psql -X -v ON_ERROR_STOP=1 -d poykee_negotiation_test_local -f tests/negotiation-db.integration.sql
dropdb poykee_negotiation_test_local
npx tsc --noEmit
# Use phase 3/4 synthetic loopback fixture and build commands from earlier docs.
```
Run real transaction concurrency cases in isolated staging, then verify
all role boundaries and the actual mobile/tablet/desktop visual flows.
No actual account was created, no offer was dispatched, no real price minimum
was configured. This is a no-paid-API negotiation engine; no LLM call is involved.
