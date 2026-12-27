# LOCAL ONLY: Phase 4 routes against the loopback test fixture; no real writes.
import csv, datetime, io, json, os, re, subprocess, urllib.error, urllib.request, uuid
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
URL="http://127.0.0.1:45784"
cookies=json.loads(subprocess.check_output(["node",str(ROOT/"tests/trade-fixture.cjs"),"cookies"],text=True))
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None
opener=urllib.request.build_opener(NoRedirect)
def call(path,role=None,body=None,content_type="application/json",origin=URL):
    headers={}
    if role:headers["Cookie"]=cookies[role]
    if body is not None:
        headers["Content-Type"]=content_type;headers["Origin"]=origin
        if not isinstance(body,bytes):body=json.dumps(body).encode()
    req=urllib.request.Request(URL+path,data=body,headers=headers)
    try:
        with opener.open(req) as r:return r.status,r.read().decode(),r.headers
    except urllib.error.HTTPError as e:return e.code,e.read().decode(),e.headers
def expect(code,path,role=None,body=None,content_type="application/json",origin=URL):
    status,text,headers=call(path,role,body,content_type,origin)
    assert status==code,(path,role,status,code,text[:500])
    return text,headers

public,_=expect(200,"/find?q=Religious+paintings")
if os.getenv("FIXTURE_STOCK_FAIL")=="1":
    assert "Fixture Madonna" not in public and "Fixture New Madonna" not in public
    print("Registry outage excludes all eligible results rather than exposing catalog-only stock.")
    raise SystemExit(0)
assert "Fixture Madonna" in public and "Fixture New Madonna" in public
assert "Fixture Unverified Christ" not in public and "PRIVATE-EVIDENCE" not in public and "IL-A" not in public
expect(307,"/poykee-admin/trade/stock","a")
expect(307,"/poykee-admin/trade/matches","b")
admin,_=expect(200,"/poykee-admin/trade/stock","admin")
assert "Verified physical stock" in admin and "Preview an inventory export" in admin
matches,_=expect(200,"/poykee-admin/trade/matches","admin")
assert "a@example.invalid" in matches and "Fixture New Madonna" in matches
assert "unapproved@example.invalid" not in matches and "PRIVATE-EVIDENCE" not in matches
form={"business":"STOCK-FIXTURE","country":"USA","website":"","quantity":"1","budget":"150","currency":"USD","interests":"Religious","notes":""}
body={"requestKey":str(uuid.uuid4()),"itemIds":["work-d"],"form":form}
expect(409,"/api/trade/requests","a",body)
saved=json.loads(expect(201,"/api/trade/requests","a",{**body,"requestKey":str(uuid.uuid4()),"itemIds":["work-a"]})[0])
offer={"id":saved["id"],"amount":"125","currency":"USD","excludesShippingAndTaxes":True}
expect(403,"/api/admin/offer-check","a",offer)
expect(403,"/api/admin/offer-check","admin",offer,origin="https://example.invalid")
result=json.loads(expect(200,"/api/admin/offer-check","admin",offer)[0])
assert result=={"status":"manual_review","reason":"within_private_limits"}
assert json.loads(expect(200,"/api/admin/offer-check","admin",{**offer,"amount":"100"})[0])["reason"]=="below_private_limits"
assert json.loads(expect(200,"/api/admin/offer-check","admin",{**offer,"excludesShippingAndTaxes":False})[0])["reason"]=="shipping_not_separated"
assert "Check a proposed lot against private rules" in expect(200,"/poykee-admin/trade/"+saved["id"],"admin")[0]
now=datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()
buffer=io.StringIO()
writer=csv.writer(buffer)
writer.writerow(["stock_ref","product_id","location","status","checked_at","first_verified_at","catalog_linked_at","evidence_ref"])
writer.writerow(["NEW-DRY-RUN","work-d","FR","available",now,now,now,"synthetic checked photo"])
boundary="Fixture"+uuid.uuid4().hex
data=(f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="fixture.csv"\r\nContent-Type: text/csv\r\n\r\n'+buffer.getvalue()+f"\r\n--{boundary}--\r\n").encode()
content="multipart/form-data; boundary="+boundary
expect(403,"/api/admin/stock-preview","a",data,content)
preview=json.loads(expect(200,"/api/admin/stock-preview","admin",data,content)[0])
assert preview["dryRun"] and preview["counts"]["eligible"]==1
assert "Fixture Unverified Christ" not in expect(200,"/find?q=Religious+paintings")[0]
# Real Next.js progressive enhancement Server Action. Only the internal ledger changes.
action=re.search(r'name="(\$ACTION_ID_[^"]+)"',matches)
assert action,"Missing review action"
boundary="Fixture"+uuid.uuid4().hex
fields={action.group(1):"","owner":"22222222-2222-4222-8222-222222222222","ref":"IL-C","days":"14"}
data=b"".join((f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n').encode() for key,value in fields.items())+f"--{boundary}--\r\n".encode()
code,_,headers=call("/poykee-admin/trade/matches","admin",data,"multipart/form-data; boundary="+boundary)
assert code==303 and "review=saved" in headers.get("Location",""),(code,headers)
after,_=expect(200,"/poykee-admin/trade/matches","admin")
assert "Fixture New Madonna" not in after
assert "Fixture New Madonna" in expect(200,"/find?q=Religious+paintings")[0]
print("Phase 4 HTTP checks passed: stock gate, role isolation, request revalidation, dry-run CSV, private offer check and considered ledger.")
