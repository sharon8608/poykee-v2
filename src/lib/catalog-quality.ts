import type { Product } from "./products";

// The legacy Wix importer stripped paragraph boundaries. Restore known field
// boundaries without inventing information or rewriting the source inventory.
export function formatDescription(value: string) {
  return value.replace(/\\r?\\n/g, "\n")
    .replace(/<\/?(?:p|div|br)\b[^>]*>/gi, "\n")
    .replace(/(\d(?:[.,]\d+)?\s*(?:cm|inches?))(?=[a-z])/gi, "$1\n")
    .replace(/\b(canvas|board|cardboard|paper|wood|panel|isorel|copper|linen)(?=\d|(?:un)?signed|dated|holes|scratches|stains)/gi, "$1\n")
    .replace(/\b(canvas|board|cardboard|paper|wood|panel|isorel|copper|linen)(?=[A-Z])/g, "$1\n")
    .replace(/\b((?:un)?signed)(?=\d|holes|scratches|stains|tears|missing|small|tiny|old|restoration|dated|indents?)/gi, "$1\n")
    .replace(/([a-zA-Z])(?=\d+(?:[.,]\d+)?\s*[x×]\s*\d)/g, "$1\n")
    .split(/\r?\n/).map(line=>line.trim()).filter(Boolean).join("\n");
}

export function recordedDimensions(description: string): string | null {
  const match = formatDescription(description).match(/\b(\d{1,3}(?:[.,]\d{1,2})?)\s*[x×]\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*cm\b/i);
  if (!match || Number(match[1].replace(",", ".")) <= 0 || Number(match[2].replace(",", ".")) <= 0) return null;
  return match[1] + " × " + match[2] + " cm";
}

export function catalogQuality(product: Product): Product {
  const p = {...product,description:formatDescription(product.description)};
  // Public presentation corrections, keeping the original slug/ID/SKU and
  // legacy-photo correspondence. Do not change chronology or attribution elsewhere.
  if (p.id === "55adb776-b6fc-4883-bc0e-29b183e87ac3" && /1914/.test(p.description)) {
    return {...p,name:"Acropolis at Sunset — Signed Oil Painting, dated 1914",collection:p.collection.map(c=>/19th\s+paintings/i.test(c)?"20th Paintings":c)};
  }
  if (p.id === "01cd7a07-0256-458e-bebd-f7540ae17995" && /34\s*[x×]\s*24\s*cm/i.test(p.description)) {
    return {...p,name:"Village Street — Signed Oil on Canvas, Lambert attribution to confirm",collection:["Landscapes / Cityviews","Paintings"]};
  }
  return p;
}
