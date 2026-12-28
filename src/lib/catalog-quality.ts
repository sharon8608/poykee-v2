import type { Product } from "./products";

// Restore known legacy import boundaries without changing the underlying
// condition, dimensions, authorship or source record.
export function formatDescription(value: string) {
  return value.replace(/\\r?\\n/g, "\n")
    .replace(/<\/?(?:p|div|br)\b[^>]*>/gi, "\n")
    // Do not backtrack from "inches" to "inche" (or to "inch").
    .replace(/(\d(?:[.,]\d+)?\s*(?:cm|mm|inches|inch(?!es)))(?=[a-z])/gi, "$1\n")
    .replace(/\b(canvas|board|cardboard|paper|wood|panel|isorel|copper|linen|print)(?=\d|(?:un)?signed|dated|holes?|scratches|stains|damag|folds?|cuts?|stick|laminat|cracks?|tears?|restor|repairs?|small|tiny|missing|glued|need|dirty|dimension|stamp|artist|written|foxing|mount|indent|torn)/gi, "$1\n")
    .replace(/\b(canvas|board|cardboard|paper|wood|panel|isorel|copper|linen)(?=[A-Z])/g, "$1\n")
    .replace(/\b((?:un)?signed)(?=\d|holes?|scratches|stains|tears?|missing|small|tiny|old|restoration|dated|indents?|damag|folds?|cuts?|stick|laminat|cracks?|repairs?|need|dirty|stamp)/gi, "$1\n")
    .replace(/\b((?:17|18|19|20)\d{2})(?=gelatin|albumen|dimension|folds|dirty|small|artist|stains)/gi,"$1\n")
    .replace(/([a-zA-Z])(?=\d+(?:[.,]\d+)?\s*[x×]\s*\d)/g, "$1\n")
    .replace(/\b(cardboard|canvas|wood|paper|panel)\s*\?\s*cm\b(?=\s|$)/gi,"$1\nDimensions to confirm")
    .replace(/\b(cardboard|canvas|wood|paper|panel)\s*\?\s*cm(?=signed|unsigned)/gi,"$1\nDimensions to confirm\n")
    .split(/\r?\n/).map(line=>line.trim()).filter(Boolean).join("\n");
}

export function recordedDimensions(description: string): string | null {
  const match = formatDescription(description).match(/\b(\d{1,3}(?:[.,]\d{1,2})?)\s*[x×]\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*cm\b/i);
  if (!match || Number(match[1].replace(",", ".")) <= 0 || Number(match[2].replace(",", ".")) <= 0) return null;
  return match[1] + " × " + match[2] + " cm";
}

// Exact IDs, no fuzzy title matches. Explicit dates recorded in the title
// support these catalogue period changes; they are not new authentication.
const dated:Record<string,{year:string;from:RegExp;to:string}>={
  "a49f371f-55b5-4136-a9a7-fd1123e8fea3":{year:"1888",from:/^20th Paintings$/i,to:"19th Paintings"},
  "c3918f97-bab5-4024-9a4e-8c03a66493c6":{year:"1954",from:/^19th Paintings$/i,to:"20th Paintings"},
  "dc84ab1f-9cc4-4720-8bf3-9189a4b0e927":{year:"1906",from:/^19th Paintings$/i,to:"20th Paintings"},
  "200f00da-45dd-48ca-9a39-a3f797f4306f":{year:"1910",from:/^19th Drawings$/i,to:"20th Drawings"},
};
const uncertain=new Set(["01cd7a07-0256-458e-bebd-f7540ae17995","284d2ac4-279a-4032-bff0-392ddec49347","329a5aff-ac0d-4c61-aac6-e00b8de8cded"]);
export function correctedCatalogueFacts(p:Product){
  const date=dated[p.id];
  const period=date&&p.name.includes(date.year)?(p.id==="200f00da-45dd-48ca-9a39-a3f797f4306f"?"c. ":"")+date.year:p.id==="55adb776-b6fc-4883-bc0e-29b183e87ac3"&&/1914/.test(p.description)?"1914":uncertain.has(p.id)?null:undefined;
  return {period,holdArtist:uncertain.has(p.id),holdTechnique:p.id==="329a5aff-ac0d-4c61-aac6-e00b8de8cded",holdSubject:uncertain.has(p.id)};
}

export function catalogQuality(product: Product): Product {
  const p = {...product,description:formatDescription(product.description)};
  if (p.id === "55adb776-b6fc-4883-bc0e-29b183e87ac3" && /1914/.test(p.description)) {
    return {...p,name:"Acropolis at Sunset — Signed Oil Painting, dated 1914",collection:p.collection.map(c=>/19th\s+paintings/i.test(c)?"20th Paintings":c)};
  }
  if (p.id === "01cd7a07-0256-458e-bebd-f7540ae17995" && /34\s*[x×]\s*24\s*cm/i.test(p.description)) {
    return {...p,name:"Village Street — Signed Oil on Canvas, Lambert attribution to confirm",collection:["Landscapes / Cityviews","Paintings"]};
  }
  if(p.id==="1033bc10-c0e3-4d49-80c5-35ba3ccc8f81"&&/signed,\s*191717\s*cm/i.test(p.description))return {...p,description:p.description.replace(/signed,\s*191717\s*cm/i,"signed\nDate and dimensions to confirm")};
  const date=dated[p.id];
  if(date&&p.name.includes(date.year))return {...p,collection:p.collection.map(c=>date.from.test(c)?date.to:c)};
  if(p.id==="284d2ac4-279a-4032-bff0-392ddec49347"&&/1884\s*[-–]\s*1854/.test(p.name)){
    return {...p,name:"Landscape — Maurice Delfieu attribution to confirm",collection:["Landscapes / Cityviews","Paintings"]};
  }
  if(p.id==="329a5aff-ac0d-4c61-aac6-e00b8de8cded"&&/pastel on paper/i.test(p.description)&&/oil painting/i.test(p.name)){
    return {...p,name:"Religious Artwork — Mary and Christ, medium and date to confirm",collection:["Religion / Mythology","Works on Paper"]};
  }
  return p;
}
