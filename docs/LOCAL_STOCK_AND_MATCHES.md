# Poykee — local phase 4: confirmed inventory and buyer matching

This continues phase 3 without deployment, publication, production writes,
mail, paid APIs, or any actual inventory import. The source is local; the
schema is an unapplied SQL draft. All functionality is gated off by default.

## New administrator screens
- `/poykee-admin/trade/stock`: read-only registry overview and CSV validation.
- `/poykee-admin/trade/matches`: newly verified/linked artworks that match
  saved interests from approved trade accounts. Shows an internal English
  message draft, with no prices or private inventory details. Marking an
  item considered suppresses it for the same buyer and physical reference.
  It is NOT a message log or evidence of marketing consent.
- `/poykee-admin/trade/[id]`: private offer check for an entire selected lot.
  Explicitly separate art amount from shipping, duties and taxes. Uses the
  current eligible stock, checks each configured floor, and does not convert
  USD/EUR. Even a satisfactory amount always requires human approval.

## Verified stock export contract

Do not export an entire catalogue and call it verified. A physical inventory
record requires an exact unique reference and a documented physical check.
The registry is independent of market listings. Exact catalogue ID is optional
until the verified physical work has been linked (never infer from title/SKU).
Columns, in UTF-8 CSV (header required):

| Column | Rule |
| --- | --- |
| stock_ref | Stable unique physical artwork reference, case-insensitive ASCII letters/digits/underscore/hyphen. Never recycle references. |
| product_id | Exact immutable product ID from verified mapping, or empty for an unpublished/unlinked artwork. |
| location | FR or IL; stored privately, not returned in public search responses. |
| status | available, reserved, sold, or unverified. |
| checked_at | Last genuine physical availability check, ISO 8601 timezone timestamp. |
| first_verified_at | First actual verification; never reset on a fresh export/recheck. |
| catalog_linked_at | When the work was reliably linked to the exact catalogue ID; empty if unlinked. Preserve unless linkage genuinely changes. |
| evidence_ref | Private stable reference to evidence. Required for available; may be empty for nonavailable. No personal documents or credentials. |

The CSV preview validates only. It never writes a file, applies a schema,
uses an AI/photo matching service, updates the actual registry, publishes,
or sends any messages. Fix every identity conflict before import. Incomplete
or absent catalogue mappings stay offline. The real inventory Israel/France
is still being reviewed; no inferred mappings have been inserted.

## Activation (future staging only)
- Draft SQL: `supabase/drafts/20261227_verified_stock_and_match_review.sql`.
  Review grants with previous trade portal SQL; no real PostgreSQL test yet.
- `POYKEE_VERIFIED_STOCK_ENABLED=true`: enables the concierge gate; false
  by default. Do not set true before complete verified data is available,
  staged and reconciled. Read failure refuses concierge results, rather than
  falling back to unverified listings. Main product pages and checkout remain
  as before (this is NOT yet an inventory synchronisation system).
- `POYKEE_VERIFIED_STOCK_MAX_AGE_DAYS=7`: provisional browsing freshness,
  configurable within 1–30 days. Confirm a practical policy for physical
  checks and sold/reserved updates before enabling. Quote checking is stricter
  (24 hours). Neither browsing nor a quote check is a hold/reservation.
- `POYKEE_TRADE_PORTAL_ENABLED` and `POYKEE_TRADE_WRITES_ENABLED` remain
  independently off by default. Writes enable only existing request/draft/
  preference functions and the internal considered ledger; not inventory
  imports, offers or mail.
- The match window can be 7, 14 or 30 days. Regular stock checks never create
  a new item. Only first verification or actual catalogue linkage does.
  Match uses catalogue USD prices; private trade prices are not assumed.
  Merchant account approval is checked at review time; consent must be
  separately confirmed. Draft links use the existing poykee.com canonical
  domain; confirm production domain before use.

## Testing and limitations

- 35 dependency-free Node tests pass (23 previous + 12 phase-4 cases).
- Phase-4 HTTP fixture and CSV integration tests are prepared, but the
  Next.js/PapaParse dependencies from the previous scratch directory were
  cleaned. Do not misinterpret the old .next artifacts as a phase-4 build.
- No live GUI/device verification, real customer accounts, external email,
  stock reconciliation, server build, or PostgreSQL migration test in phase 4.
- The new screens use responsive single-column layouts at narrow widths and
  two columns at larger widths; actual phone/tablet checks must be performed.

## Reproduce in a local environment after restoring npm dependencies

Use the existing project's approved package installation; no real secrets:

```bash
node --test tests/*.test.mjs
node --test tests/inventory-preview.integration.mjs
npx tsc --noEmit
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:45783 \
NEXT_PUBLIC_SUPABASE_ANON_KEY=fixture-anon-only \
NEXT_FONT_GOOGLE_MOCKED_RESPONSES="$PWD/tests/font-fixture.cjs" \
NEXT_TELEMETRY_DISABLED=1 npm run build -- --webpack
bash tests/run-trade-local.sh
POYKEE_VERIFIED_STOCK_ENABLED=true bash tests/run-trade-local.sh
FIXTURE_STOCK_FAIL=1 POYKEE_VERIFIED_STOCK_ENABLED=true bash tests/run-trade-local.sh
```

## Next development milestone

Rebuild and test the full UI with isolated synthetic accounts, then add
verified dimension/technique/condition metadata and a buyer-facing structured
answer/clarification flow. Only after final inventory verification:
review physical-to-catalogue mapping, apply SQL in separate staging DB,
prove sales/reservations synchronise across marketplaces (without an eBay
developer API), and define the trade pricing and messaging approval policy.
No auto-negotiation or proactive outreach should start before approval.
