"""Prepare a minimal private Wix contact import; never exports phone/address."""
import csv,collections,re,json,sys,unicodedata
from pathlib import Path
def cleaned(s,limit):
    return re.sub(r"\s+"," ",(s or "").replace("\x00","")).strip()[:limit]
def country(s):
    value=cleaned(s,80)
    return {"us":"United States","usa":"United States","united states":"United States","uk":"United Kingdom","britain":"United Kingdom","swiss":"Switzerland",".":"","-":"","france":"France"}.get(value.lower(),value)
def normalized(s):
    return unicodedata.normalize("NFKC",s).casefold()
def prepare(path):
    with open(path,encoding="utf-8-sig",newline="") as f:
        reader=csv.DictReader(f); rows=list(reader)
        if not {"First Name","Last Name","Email","Country","Previous purchase"}.issubset(reader.fieldnames or []):raise ValueError("Wrong CSV columns")
    groups=collections.defaultdict(list);invalid=0
    for row in rows:
        email=(row.get("Email") or "").strip().lower()
        if len(email)>320 or not re.fullmatch(r"[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+",email):invalid+=1;continue
        groups[email].append(row)
    result=[]
    for email,records in sorted(groups.items()):
        names={normalized(cleaned(x["First Name"],120)+" "+cleaned(x["Last Name"],120)).strip() for x in records if cleaned(x["First Name"],120) or cleaned(x["Last Name"],120)}
        countries={country(x["Country"]) for x in records if country(x["Country"])}
        hints={}
        for item in records:
            val=cleaned(item["Previous purchase"],500)
            if val and val not in {".","-","?","n/a"}:hints.setdefault(normalized(val),val)
        first=next((x for x in records if cleaned(x["First Name"],120) or cleaned(x["Last Name"],120)),records[0])
        result.append(dict(email=email,first_name=cleaned(first["First Name"],120) if len(names)<=1 else "",last_name=cleaned(first["Last Name"],120) if len(names)<=1 else "",country=next(iter(countries)) if len(countries)==1 else "",purchase_hints=list(hints.values())[:100],source_rows=len(records),needs_review=len(names)>1 or len(countries)>1))
    return result,dict(rows=len(rows),valid_unique=len(result),invalid_rows=invalid,duplicates=sum(r["source_rows"]-1 for r in result),with_purchase_hints=sum(bool(r["purchase_hints"]) for r in result),identity_review=sum(r["needs_review"] for r in result),countries=dict(collections.Counter(r["country"] or "Unknown" for r in result).most_common(8)))
if __name__=="__main__":
    rows,stats=prepare(Path(sys.argv[1]))
    if "--json" in sys.argv:print(json.dumps(rows,ensure_ascii=False))
    else:print(json.dumps(stats,ensure_ascii=False))
