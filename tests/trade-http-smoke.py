# LOCAL ONLY: exercises the built app against tests/trade-fixture.cjs.
import json, subprocess, urllib.error, urllib.request
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
URL="http://127.0.0.1:45784"
cookies=json.loads(subprocess.check_output(["node",str(ROOT/"tests/trade-fixture.cjs"),"cookies"],text=True))
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None
opener=urllib.request.build_opener(NoRedirect)
def call(path,role=None,body=None,origin=None):
    headers={}
    if role:headers["Cookie"]=cookies[role]
    if body is not None:
        headers["Content-Type"]="application/json"
        headers["Origin"]=origin or URL
    req=urllib.request.Request(URL+path,headers=headers,data=json.dumps(body).encode() if body is not None else None)
    try:
        with opener.open(req) as r:return r.status,r.read().decode(),r.headers
    except urllib.error.HTTPError as e:return e.code,e.read().decode(),e.headers
def expect(code,path,role=None,body=None,origin=None):
    status,text,headers=call(path,role,body,origin)
    assert status==code,(path,role,status,code,text[:500])
    return text,headers

form={"business":"FIXTURE-A-ONLY","country":"USA","website":"","quantity":"2","budget":"150.25","currency":"USD","interests":"Religious art","notes":""}
body={"requestKey":"77777777-7777-4777-8777-777777777777","itemIds":["work-a"],"form":form}
expect(403,"/api/trade/requests",body=body)
expect(403,"/api/trade/requests","unapproved",body)
expect(403,"/api/trade/requests","admin",body)
expect(403,"/api/trade/requests","a",body,"https://example.invalid")
expect(400,"/api/trade/requests","a",{**body,"owner_id":"33333333-3333-4333-8333-333333333333"})
expect(409,"/api/trade/requests","a",{**body,"itemIds":["sold-work"]})
saved,_=expect(201,"/api/trade/requests","a",body)
saved=json.loads(saved)
again,_=expect(200,"/api/trade/requests","a",body)
assert json.loads(again)["id"]==saved["id"]
print("API controls: anonymous, unapproved, admin, origin, ownership injection and stale stock rejected; duplicate prevented.",flush=True)
a,_=expect(200,"/trade/account","a")
b,_=expect(200,"/trade/account","b")
assert "FIXTURE-A-ONLY" in a and "FIXTURE-B-ONLY" not in a
assert "FIXTURE-B-ONLY" in b and "FIXTURE-A-ONLY" not in b
for html in (a,b):
    assert "PRIVATE-DRAFT-MARKER-848" not in html and "floor_cents" not in html and "draft_amount_cents" not in html
expect(307,"/poykee-admin/trade","a")
expect(307,"/poykee-admin/trade/pricing?id=work-a","b")
expect(403,"/api/etsy/status","a")
expect(307,"/trade/account","unapproved")
admin,_=expect(200,"/poykee-admin/trade","admin")
assert "FIXTURE-A-ONLY" in admin and "FIXTURE-B-ONLY" in admin
private,_=expect(200,"/poykee-admin/trade/55555555-5555-4555-8555-555555555555","admin")
assert "PRIVATE-DRAFT-MARKER-848" in private
pricing,_=expect(200,"/poykee-admin/trade/pricing?id=work-a","admin")
assert "123.45" in pricing and "Private minimum" in pricing
print("Actor isolation: merchant A cannot see B or admin; merchant B cannot see A, draft or minimum; administrator can review both.")
public,_=expect(200,"/trade")
assert "PRIVATE-DRAFT-MARKER-848" not in public and "123.45" not in public
merchant,_=expect(200,"/trade?item=work-a","a")
assert "Trade account" in merchant or "My trade account" in merchant
saved_a,_=expect(200,"/trade/account/searches","a")
saved_b,_=expect(200,"/trade/account/searches","b")
assert "FIXTURE-SAVED-A" in saved_a and "FIXTURE-SAVED-B" not in saved_a
assert "FIXTURE-SAVED-B" in saved_b and "FIXTURE-SAVED-A" not in saved_b
assert "Notifications are not active" in saved_a
print("Saved preferences: owner isolation passed. No notification subscription or message.")
print("Public catalog never includes private draft/floor fields. Local HTTP smoke passed.")

# Test real Next.js Server Actions via their SSR multipart forms in the fixture.
import re,uuid
def action_id(html, button_text):
    forms=re.findall(r"<form\b[^>]*>.*?</form>",html,re.S)
    for form_html in forms:
        if button_text in form_html:
            match=re.search(r'name="(\$ACTION_ID_[^"]+)"',form_html)
            if match:return match.group(1)
    raise AssertionError("No action form for "+button_text)

def post_action(path,role,action,fields):
    boundary="PoykeeFixture"+uuid.uuid4().hex
    values={action:"",**fields}
    body=b"".join(("--"+boundary+"\r\nContent-Disposition: form-data; name=\""+key+"\"\r\n\r\n"+value+"\r\n").encode() for key,value in values.items())+("--"+boundary+"--\r\n").encode()
    req=urllib.request.Request(URL+path,data=body,headers={"Cookie":cookies[role],"Origin":URL,"Content-Type":"multipart/form-data; boundary="+boundary})
    try:
        with opener.open(req) as r:return r.status,r.headers,r.read().decode()
    except urllib.error.HTTPError as e:return e.code,e.headers,e.read().decode()

# A writes a new saved preference and B cannot remove it or see it.
code,headers,text=post_action("/trade/account/searches","a",action_id(saved_a,"Save search"),{"label":"FIXTURE-NEW-SAVED-A","query":"Religious paintings under $250","type":"","max":""})
assert code==303 and "result=saved" in headers.get("Location",""),(code,headers,text[:300])
new_a,_=expect(200,"/trade/account/searches","a")
assert "FIXTURE-NEW-SAVED-A" in new_a
new_b,_=expect(200,"/trade/account/searches","b")
assert "FIXTURE-NEW-SAVED-A" not in new_b
code,headers,text=post_action("/trade/account/searches","b",action_id(new_b,"Remove"),{"id":"88888888-8888-4888-8888-888888888888"})
assert code==303 and "result=error" in headers.get("Location",""),(code,headers,text[:300])
assert "FIXTURE-SAVED-A" in expect(200,"/trade/account/searches","a")[0]
code,headers,text=post_action("/trade/account/searches","a",action_id(new_a,"Remove"),{"id":"88888888-8888-4888-8888-888888888888"})
assert code==303 and "result=removed" in headers.get("Location",""),(code,headers,text[:300])
assert "FIXTURE-SAVED-A" not in expect(200,"/trade/account/searches","a")[0]

# Draft write and confidential floor write should not change public products.
review_path="/poykee-admin/trade/55555555-5555-4555-8555-555555555555"
code,headers,text=post_action(review_path,"admin",action_id(private,"Save private draft"),{"id":"55555555-5555-4555-8555-555555555555","notes":"FIXTURE-NEW-PRIVATE-DRAFT","amount":"123.99","currency":"EUR"})
assert code==303 and "review=saved" in headers.get("Location",""),(code,headers,text[:300])
assert "FIXTURE-NEW-PRIVATE-DRAFT" in expect(200,review_path,"admin")[0]
assert "FIXTURE-NEW-PRIVATE-DRAFT" not in expect(200,"/trade/account","b")[0]

code,headers,text=post_action("/poykee-admin/trade/pricing?id=work-a","admin",action_id(pricing,"Save private minimum only"),{"id":"work-a","amount":"124.56","currency":"USD"})
assert code==303 and "save=saved" in headers.get("Location",""),(code,headers,text[:300])
assert "124.56" in expect(200,"/poykee-admin/trade/pricing?id=work-a","admin")[0]
public_price,_=expect(200,"/find?q=Religious+paintings")
assert "124.56" not in public_price and "320.00" in public_price
assert "124.56" not in expect(200,"/trade?item=work-a","a")[0]
print("Real local Server Actions: saved search create/delete, cross-account delete blocked, private quote saved, private minimum saved with catalog price unchanged.")
