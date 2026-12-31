#!/usr/bin/env python3
"""Read-only audit of Google Search Console export against a product snapshot.

Input: Search Console drilldown ZIP or CSV; JSONL snapshot with
id, slug, title, published, inventory from products. Never writes the database.
Current product redirect rules mirror src/lib/legacy-url.ts and catalog.ts.
Suggestions are deliberately not redirect rules.
"""
import argparse
import collections
import csv
import io
import json
import re
import unicodedata
import urllib.parse
import zipfile
from pathlib import Path

BASE = "https://poykee.com"
STATIC = {"/about-us": "/about", "/painting": "/products?category=paintings",
          "/prints": "/products?category=prints"}


def candidates(slug):
    if not slug or len(slug) > 220 or any(not (c == "-" or unicodedata.category(c)[0] in "LN") for c in slug):
        return []
    exact = slug.lower()
    normalized = "".join(c for c in unicodedata.normalize("NFD", exact)
                         if not 0x0300 <= ord(c) <= 0x036f)
    return list(dict.fromkeys([exact, normalized]))


def get_rows(path):
    if path.suffix.lower() == ".zip":
        with zipfile.ZipFile(path) as z:
            tables = [n for n in z.namelist() if Path(n).name.lower() in ("tableau.csv", "table.csv")]
            if len(tables) != 1:
                raise ValueError("A single detailed URL table is required, not the coverage overview.")
            data = z.read(tables[0]).decode("utf-8-sig")
    else:
        data = path.read_text(encoding="utf-8-sig")
    rows = csv.reader(io.StringIO(data))
    header = next(rows)
    if not header or header[0].strip().lower() != "url":
        raise ValueError("Expected URL as the first column of the detailed report.")
    return [(row[0], row[1] if len(row) > 1 else "") for row in rows if row and row[0]]


def product_url(product):
    return BASE + "/products/" + urllib.parse.quote(product["slug"], safe="")


def audit(rows, products):
    by_slug = collections.defaultdict(list)
    title_counts = collections.Counter(p["title"] for p in products)
    for p in products:
        by_slug[p["slug"]].append(p)
    for url, crawl in rows:
        parsed = urllib.parse.urlsplit(url)
        path = urllib.parse.unquote(parsed.path)
        status, target, suggestion = "OTHER_LEGACY_PATH", "", ""
        if parsed.scheme not in ("http", "https") or parsed.hostname not in ("poykee.com", "www.poykee.com"):
            status = "OUTSIDE_PROPERTY"
        elif path in STATIC:
            status, target = "NEW_STATIC_REDIRECT", BASE + STATIC[path]
        elif path.startswith("/product-page/"):
            keys = candidates(path.removeprefix("/product-page/"))
            hits = [p for key in keys for p in by_slug.get(key, [])]
            if len(hits) == 1:
                p = hits[0]
                if p["published"] is not True:
                    status = "UNPUBLISHED"
                elif title_counts[p["title"]] != 1:
                    status, suggestion = "AMBIGUOUS_TITLE", product_url(p)
                else:
                    status = "CURRENT_RULE_POSITIVE_INVENTORY" if (p["inventory"] or 0) > 0 else "CURRENT_RULE_ZERO_INVENTORY"
                    target = product_url(p)
            elif len(hits) > 1:
                status = "AMBIGUOUS_SLUG"
            else:
                status = "UNMATCHED"
                # A duplicated Wix title can be a different physical original.
                # Suggestions only: never translate these into runtime redirects.
                if keys:
                    normalized = keys[-1]
                    stripped = re.sub(r"^(?:copy-of-)+", "", normalized)
                    base = re.sub(r"-\d+$", "", stripped)
                    guesses = [p for key in dict.fromkeys([stripped, base])
                               if key != normalized for p in by_slug.get(key, [])
                               if p["published"] is True]
                    suggestion = " | ".join(dict.fromkeys(product_url(p) for p in guesses))
        yield (url, crawl, status, target, suggestion)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("coverage", type=Path)
    parser.add_argument("catalog_jsonl", type=Path)
    parser.add_argument("output_csv", type=Path)
    args = parser.parse_args()
    products = [json.loads(line) for line in args.catalog_jsonl.read_text(encoding="utf-8").splitlines() if line]
    if len({p["id"] for p in products}) != len(products):
        raise ValueError("Catalogue snapshot has duplicate ids.")
    output = list(audit(get_rows(args.coverage), products))
    with args.output_csv.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["URL Google", "Dernière exploration", "Statut", "Destination déterminée", "Piste à vérifier (non validée)"])
        writer.writerows(output)
    print(json.dumps({"total": len(output), "status": collections.Counter(row[2] for row in output)}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
