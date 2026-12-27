import type { Product } from "../products";

// Deterministic, read-only first version. No external model, currency conversion
// or inference about stock, authenticity, dimensions or condition.
export const artTypes = [
  { value: "paintings", label: "Paintings", words: ["painting", "paintings", "peinture", "peintures", "oil on canvas", "oil painting", "huile sur toile", "tableau", "tableaux"] },
  { value: "drawings", label: "Drawings & works on paper", words: ["drawing", "drawings", "dessin", "dessins", "watercolor", "watercolour", "aquarelle", "pastel", "sketch", "sketches"] },
  { value: "prints", label: "Prints", words: ["print", "prints", "engraving", "engravings", "etching", "lithograph", "lithographs", "gravure", "gravures", "estampe", "estampes"] },
  { value: "photography", label: "Photography", words: ["photography", "photograph", "photographs", "photo", "photos", "photographie", "photographies", "cdv"] },
] as const;
type ArtType = (typeof artTypes)[number]["value"];
const subjects = [
  { label: "Religious", words: ["religious", "religion", "religieuse", "religieux", "religieuses", "sacred", "devotional", "biblical", "bible", "christ", "jesus", "madonna", "virgin mary", "vierge", "crucifixion", "saint", "saints", "vierge a l enfant", "holy family", "sainte famille", "adoration", "nativity", "nativite", "crucifix", "saint sebastian", "ecce homo"] },
  { label: "Landscape", words: ["landscape", "landscapes", "paysage", "paysages", "countryside", "campagne", "rural", "mountain landscape", "mountains", "montagne"] },
  { label: "Portrait", words: ["portrait", "portraits", "portraiture", "effigie"] },
  { label: "Nude", words: ["nude", "nudes", "nu", "nus", "nue", "nues", "academie", "academic nude", "figure study"] },
  { label: "Marine", words: ["seascape", "seascapes", "marine", "marines", "maritime", "sailing boat", "voilier", "navire"] },
  { label: "Still life", words: ["still life", "still lifes", "nature morte", "natures mortes"] },
  { label: "Botanical", words: ["botanical", "botanique", "flower", "flowers", "fleur", "fleurs", "floral", "flore"] },
  { label: "Animals", words: ["animal", "animals", "animaux", "animalier", "animaliere"] },
] as const;
const stopWords = new Set("i im am looking for find me show looking please want would like need a an the of in with from and artwork artworks art work works recherche cherche je voudrais veux montre moi trouve des un une le la les de du dans avec pour et antique antiques vintage ancien ancienne anciens anciennes".split(" "));

export function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/<[^>]*>/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
}
function includes(haystack: string, phrase: string) {
  return (" " + haystack + " ").includes(" " + phrase + " ");
}
function removePhrase(text: string, phrase: string) {
  return (" " + text + " ").replaceAll(" " + phrase + " ", " ").trim();
}
const budgetPattern = /\b(?:under|below|up to|at most|sous|max(?:imum)?\s*(?:of)?|less than|moins de|en dessous de|jusqu['’]?a|budget(?:\s+(?:of|de))?)\s*[:=]?\s*(?:usd\s*|\$\s*)?(\d+(?:\.\d{1,2})?)\s*(?:usd|us dollars?|dollars?|\$)?/gi;
const usdPattern = /(?:\$\s*(\d+(?:\.\d{1,2})?)|(\d+(?:\.\d{1,2})?)\s*(?:usd|us dollars?|dollars?))/gi;

export type Criteria = {
  query: string;
  artType: ArtType | "";
  subjects: string[];
  terms: string[];
  maxPrice: number | null;
  exclusive: boolean;
  issue: string | null;
};

export function parseCriteria(rawQuery: string, type = "", max = ""): Criteria {
  const query = rawQuery.trim().slice(0, 240);
  let text = query.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  let issue: string | null = null;
  let maxPrice: number | null = null;
  let exclusive = false;

  if (/€|£|₪|\b(?:eur|euros?|gbp|pounds?|ils|shekels?|cad|aud|chf)\b/i.test(text)) {
    issue = "Please enter a budget in US dollars (USD). We do not convert currencies yet.";
  } else if (/\d[,\s]\d{3}\b|\d,\d{1,2}\b/.test(text)) {
    issue = "Please enter amounts without thousands separators, using a decimal point if needed.";
  } else {
    const budgets = [...text.matchAll(budgetPattern)];
    if (budgets.length > 1) issue = "Please enter one maximum budget.";
    if (budgets.length === 1) {
      maxPrice = Number(budgets[0][1]);
      exclusive = /under|below|less than|moins de|en dessous de|sous/.test(budgets[0][0]);
      text = text.replace(budgetPattern, " ");
    } else {
      const prices = [...text.matchAll(usdPattern)];
      if (prices.length > 1) issue = "Please enter one maximum budget.";
      if (prices.length === 1) {
        maxPrice = Number(prices[0][1] ?? prices[0][2]);
        text = text.replace(usdPattern, " ");
      }
    }
  }

  if (max.trim()) {
    if (!/^\d+(?:\.\d{1,2})?$/.test(max.trim()) || !Number.isFinite(Number(max)) || Number(max) <= 0) {
      issue = "Please enter a positive maximum price in USD.";
    } else {
      const explicit = Number(max);
      if (maxPrice === null || explicit < maxPrice) {
        maxPrice = explicit;
        exclusive = false;
      }
    }
  }
  if (maxPrice !== null && (!Number.isFinite(maxPrice) || maxPrice <= 0)) {
    issue = "Please enter a positive maximum price in USD.";
  }

  text = normalize(text);
  // Ambiguous alternatives/negations are not silently converted into positives.
  if (/\b(?:or|ou|not|without|sans|sauf|except|exclude|between|entre|over|above|more than|plus de)\b/.test(text)) {
    issue ??= "Please search for one combination of criteria at a time, using a maximum rather than a minimum price.";
  }
  const foundTypes = artTypes.filter(item => item.words.some(word => includes(text, word)));
  const explicitType = artTypes.find(item => item.value === type)?.value ?? "";
  if (type && !explicitType) issue ??= "Please select a valid artwork type.";
  if (foundTypes.length > 1 || (explicitType && foundTypes.some(item => item.value !== explicitType))) {
    issue ??= "Please choose one artwork type for each search.";
  }
  const artType = explicitType || foundTypes[0]?.value || "";
  for (const item of foundTypes) {
    for (const word of [...item.words].sort((a,b) => b.length-a.length)) {
      // Keep specified media/techniques as additional text criteria.
      if (["oil on canvas", "oil painting", "huile sur toile", "watercolor", "watercolour", "aquarelle", "pastel", "etching", "engraving", "engravings", "lithograph", "lithographs", "gravure", "gravures"].includes(word)) continue;
      text = removePhrase(text, word);
    }
  }

  const subjectLabels: string[] = [];
  // Specific subjects (e.g. Madonna) stay as literal terms; only broad words
  // expand to synonyms. This avoids matching unrelated saints for a Mary query.
  for (const subject of subjects) {
    const broad = subject.words.slice(0, subject.label === "Religious" ? 8 : subject.label === "Marine" ? 4 : subject.label === "Nude" ? 6 : subject.words.length);
    if (broad.some(word => includes(text, word))) {
      subjectLabels.push(subject.label);
      for (const word of [...broad].sort((a,b) => b.length-a.length)) text = removePhrase(text, word);
    }
  }
  const terms = [...new Set(text.split(" ").filter(term => term && !stopWords.has(term)))];
  return { query, artType, subjects: subjectLabels, terms, maxPrice, exclusive, issue };
}

export function searchArtworks(products: Product[], criteria: Criteria): Product[] {
  if (criteria.issue || (!criteria.artType && !criteria.subjects.length && !criteria.terms.length && criteria.maxPrice === null)) return [];
  const type = artTypes.find(item => item.value === criteria.artType);

  return products.flatMap(product => {
    if (!product.visible || product.inventory <= 0 || !product.imageUrls.length) return [];
    if (criteria.maxPrice !== null && (
      !Number.isFinite(product.price) || product.price <= 0 ||
      (criteria.exclusive ? product.price >= criteria.maxPrice : product.price > criteria.maxPrice)
    )) return [];

    const title = normalize(product.name);
    const category = normalize(product.collection.join(" "));
    const full = normalize([product.name, product.description, ...product.collection, product.sku].join(" "));
    // Categories take precedence; an engraving "after an oil painting" is a print.
    if (type && !type.words.some(word => includes(category, word))) return [];
    let score = 0;
    for (const label of criteria.subjects) {
      const subject = subjects.find(item => item.label === label)!;
      if (!subject.words.some(word => includes(full, word))) return [];
      score += subject.words.some(word => includes(title, word)) ? 5 : 1;
    }
    for (const term of criteria.terms) {
      if (!includes(full, term)) return [];
      score += includes(title, term) ? 3 : 1;
    }
    return [{ product, score }];
  }).sort((a,b) => b.score - a.score || a.product.name.localeCompare(b.product.name) || a.product.id.localeCompare(b.product.id))
    .map(item => item.product);
}

// A follow-up updates only the criteria explicitly mentioned. Other criteria
// remain in effect until the visitor starts a new search.
export const MAX_FOLLOW_UPS = 4;
export function refineCriteria(previous: Criteria, message: string): Criteria {
  if (previous.issue) return previous;
  const clean = message.trim().slice(0, 160);
  const text = clean.replace(/^(?:(?:only|just|actually|rather|instead|what about|how about|seulement|uniquement|plut[oô]t|et si|finalement)\s+)+/i, "");
  const next = parseCriteria(text);
  if (next.issue) return { ...previous, issue: next.issue };
  if (!next.artType && !next.subjects.length && !next.terms.length && next.maxPrice === null) {
    return { ...previous, issue: "Add a subject, artwork type or maximum price, or start a new search." };
  }
  // Questions/unsupported open-ended requests should be handled by a human,
  // rather than falsely searching for the words "shipping" or "discount".
  if (/\b(?:shipping|delivery|condition|authenticity|discount|availability|dimensions?|livraison|etat|authenticite|remise|disponibilite)\b/.test(normalize(clean))) {
    return { ...previous, issue: "For condition, dimensions, shipping, availability, authenticity or trade offers, please contact Poykee. I can refine your catalog search by subject, type or budget." };
  }
  return {
    query: previous.query,
    artType: next.artType || previous.artType,
    subjects: [...new Set([...previous.subjects, ...next.subjects])],
    terms: [...new Set([...previous.terms, ...next.terms])],
    maxPrice: next.maxPrice !== null ? next.maxPrice : previous.maxPrice,
    exclusive: next.maxPrice !== null ? next.exclusive : previous.exclusive,
    issue: null,
  };
}
