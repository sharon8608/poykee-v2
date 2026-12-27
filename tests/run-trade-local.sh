#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Requires a previously built app using the fixture public URL/key.
node tests/trade-fixture.cjs > /tmp/poykee-trade-fixture-local.log 2>&1 & fixture=$!
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:45783 NEXT_PUBLIC_SUPABASE_ANON_KEY=fixture-anon-only SUPABASE_SECRET_KEY=fixture-service-only POYKEE_ADMIN_USER_IDS=11111111-1111-4111-8111-111111111111 POYKEE_TRADE_PORTAL_ENABLED=true POYKEE_TRADE_WRITES_ENABLED=true POYKEE_VERIFIED_STOCK_ENABLED="${POYKEE_VERIFIED_STOCK_ENABLED:-false}" POYKEE_TRADE_ORIGIN=http://127.0.0.1:45784 NEXT_TELEMETRY_DISABLED=1 node_modules/.bin/next start -H 127.0.0.1 -p 45784 > /tmp/poykee-local-trade-http.log 2>&1 & site=$!
trap 'kill "$fixture" "$site" 2>/dev/null || true' EXIT
for i in $(seq 1 20); do
  if curl -fsS --max-time 2 http://127.0.0.1:45784/find -o /dev/null 2>/dev/null; then break; fi
  sleep 1
done
if [[ "${POYKEE_VERIFIED_STOCK_ENABLED:-false}" == "true" ]]; then
  python3 tests/stock-http-smoke.py
else
  python3 tests/trade-http-smoke.py
fi
