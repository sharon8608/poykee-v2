import type { Product } from "./products";

export const categories = [
  { label: "All Works", value: "" },
  { label: "Paintings", value: "paintings" },
  { label: "Drawings", value: "drawings" },
  { label: "Prints", value: "prints" },
  { label: "Photography", value: "photography" },
  { label: "Jewelry", value: "jewelry" },
];

function normalized(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function matchesCategory(collections: string[], category: string) {
  if (!category) return true;
  const text = normalized(collections.join(" "));
  switch (category) {
    case "paintings": return /painting|peinture/.test(text);
    case "drawings": return /drawing|watercolo[u]?r|pastel|dessin|aquarelle/.test(text);
    case "prints": return /print|etching|engraving|lithograph|gravure|estampe/.test(text);
    case "photography": return /photo|cdv/.test(text);
    case "jewelry": return /jewel|bijou|brooch|necklace|bracelet|earring/.test(text);
    default: return true;
  }
}

export function filterCatalog(products: Product[], query: string, category: string, min: number | null, max: number | null) {
  const terms = normalized(query).split(" ").filter(Boolean);
  return products.filter(product => {
    if (!matchesCategory(product.collection, category)) return false;
    if (min !== null && product.price < min || max !== null && product.price > max) return false;
    const haystack = normalized([product.name, product.description, ...product.collection, product.sku].join(" "));
    return terms.every(term => haystack.includes(term));
  });
}
