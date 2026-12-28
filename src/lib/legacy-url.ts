// Wix used /product-page/:slug and sometimes retained accented characters.
// Only exact or accent-normalized slugs qualify; do not guess titles.
export function legacySlugCandidates(slug:string):string[]{
  if(!slug||slug.length>220||!/^[\p{L}\p{N}-]+$/u.test(slug))return [];
  const exact=slug.toLowerCase();
  const normalized=exact.normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  return [...new Set([exact,normalized])];
}
