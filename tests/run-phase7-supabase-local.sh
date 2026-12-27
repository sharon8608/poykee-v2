#!/usr/bin/env bash
# Disposable local Supabase; never link to a cloud project.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
for cmd in supabase docker psql node; do command -v "$cmd" >/dev/null || { echo "Missing local prerequisite: $cmd" >&2; exit 1; }; done
supabase --version
supabase init --help >/dev/null
supabase start --help >/dev/null
supabase status --help >/dev/null
supabase stop --help >/dev/null
unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_PROJECT_ID
export SUPABASE_TELEMETRY_DISABLED=1
WORK="$(mktemp -d "${TMPDIR:-/tmp}/poykee-phase7-local.XXXXXXXX")"
NET="poykee-phase7-local-$(basename "$WORK" | tr '[:upper:]' '[:lower:]' | tr '.' '-')"
init=0
network=0
cleanup() {
  if [[ "$init" == 1 ]]; then (cd "$WORK" && supabase stop --no-backup >/dev/null 2>&1) || true; fi
  if [[ "$network" == 1 ]]; then docker network rm "$NET" >/dev/null 2>&1 || true; fi
  rm -rf -- "$WORK"
}
trap cleanup EXIT
cd "$WORK"
umask 077
supabase init
init=1
# Match the intended customer signup configuration without sending any real email.
python3 - <<'PYCONFIG'
from pathlib import Path
import re
p=Path("supabase/config.toml")
s=p.read_text()
def change(section, name, value):
    global s
    pattern=r"(?ms)(^\["+re.escape(section)+r"\]\s*\n)(.*?)(?=^\[|\Z)"
    def replace(m):
        body,n=re.subn(r"(?m)^"+name+r"\s*=.*$",name+" = "+value,m.group(2))
        if not n: body=name+" = "+value+"\n"+body
        return m.group(1)+body
    s,n=re.subn(pattern,replace,s)
    if n!=1: raise RuntimeError("Missing config section "+section)
change("auth","site_url",'"http://127.0.0.1:45784"')
change("auth","additional_redirect_urls",'["http://127.0.0.1:45784/account/callback", "http://127.0.0.1:45784/account/callback?recovery=1"]')
change("auth.email","enable_confirmations","true")
p.write_text(s)
PYCONFIG
docker network create -o com.docker.network.bridge.host_binding_ipv4=127.0.0.1 "$NET" >/dev/null
network=1
# Keep the local Auth and REST services; no cloud credentials or link command.
supabase start --network-id "$NET" > "$WORK/start.log" 2>&1 || { echo "Local Supabase startup failed; inspect the disposable runner's service state." >&2; docker ps --format '{{.Names}} {{.Status}}'; exit 1; }
supabase status -o env > "$WORK/local.env"
# Refuse all URLs except the default loopback endpoints from a fresh CLI init.
DB_URL="$(node --env-file="$WORK/local.env" -e 'const u=new URL(process.env.DB_URL);if(u.protocol!=="postgresql:"||u.hostname!=="127.0.0.1"||u.port!=="54322"||u.pathname!=="/postgres")process.exit(1);process.stdout.write(u.href)')"
node --env-file="$WORK/local.env" -e 'if(process.env.API_URL!=="http://127.0.0.1:54321"||!process.env.ANON_KEY||!process.env.SERVICE_ROLE_KEY)process.exit(1)'
psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/supabase/staging/20261227_fresh_test_catalog.sql"
for name in 20261227_trade_portal 20261227_verified_stock_and_match_review 20261227_negotiation 20261227_negotiated_checkout 20261227_unified_checkout_and_bank; do
  psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/supabase/drafts/$name.sql"
done
psql "$DB_URL" -X -v ON_ERROR_STOP=1 <<'SQL'
insert into public.products(id,slug,title,published,inventory,price,image_url)
values ('api-fixture-a','api-fixture-a','Synthetic API artwork A',true,1,300,'http://127.0.0.1/fixture-a.jpg'),
       ('api-fixture-b','api-fixture-b','Synthetic API artwork B',true,1,100,'http://127.0.0.1/fixture-b.jpg');
insert into public.poykee_verified_stock(stock_ref,product_id,location,status,checked_at,first_verified_at,catalog_linked_at,evidence_ref)
select 'TEST-'||upper(id),id,'FR','available',now(),now(),now(),'synthetic API evidence' from public.products;
notify pgrst, 'reload schema';
SQL
node --env-file="$WORK/local.env" "$ROOT/tests/phase7-supabase-api-smoke.mjs"

if [[ "${POYKEE_RUN_BROWSER_TEST:-0}" == "1" ]]; then
  psql "$DB_URL" -X -v ON_ERROR_STOP=1 <<'SQL'
insert into public.products(id,slug,title,published,inventory,price,image_url,category)
values ('ui-fixture-c','ui-fixture-c','Synthetic religious drawing',true,1,300,'https://i.ebayimg.com/fixture-only-c.jpg','Drawings'),
       ('ui-fixture-d','ui-fixture-d','Synthetic landscape',true,1,100,'https://i.ebayimg.com/fixture-only-d.jpg','Paintings');
insert into public.poykee_verified_stock(stock_ref,product_id,location,status,checked_at,first_verified_at,catalog_linked_at,evidence_ref)
select 'TEST-'||upper(id),id,'FR','available',now(),now(),now(),'synthetic browser evidence'
from public.products where id in ('ui-fixture-c','ui-fixture-d');
SQL
  node --env-file="$WORK/local.env" "$ROOT/tests/phase7-browser-smoke.mjs"
fi
