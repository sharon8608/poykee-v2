import { getT, getLocale } from "@/lib/i18n/server";
export default async function CatalogSearch({ query = "", category = "", min = "", max = "", longest = "", sort = "default", filters = false }: {
  query?: string; category?: string; min?: string; max?: string; longest?:string; sort?:string; filters?: boolean;
}) {
  const t=await getT(),fr=(await getLocale())==="fr",unit=fr?"cm":"in";
  return (
    <form action="/products" method="GET" className="grid min-w-0 grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
      {category && <input type="hidden" name="category" value={category} />}
      <div className="col-span-2 min-w-0 sm:min-w-56 sm:flex-1">
        <label htmlFor="catalog-query" className="mb-2 block text-xs uppercase tracking-wider text-neutral-600">{t("Search the collection")}</label>
        <input id="catalog-query" type="search" name="q" defaultValue={query} maxLength={150}
          placeholder={t("Artist, landscape, 19th century, reference…")}
          className="min-h-12 min-w-0 w-full border border-neutral-300 px-3 py-3 text-base sm:text-sm focus:border-black focus:outline-none" />
      </div>
      {filters && (
        <>
          <div className="min-w-0 sm:w-28">
            <label htmlFor="catalog-min" className="mb-2 block text-xs text-neutral-600">{t("Min price ($)")}</label>
            <input id="catalog-min" type="number" name="min" min="0" step="0.01" defaultValue={min} placeholder="0"
              className="min-h-12 min-w-0 w-full border border-neutral-300 px-3 py-3 text-base sm:text-sm" />
          </div>
          <div className="min-w-0 sm:w-28">
            <label htmlFor="catalog-max" className="mb-2 block text-xs text-neutral-600">{t("Max price ($)")}</label>
            <input id="catalog-max" type="number" name="max" min="0" step="0.01" defaultValue={max} placeholder={t("Any")}
              className="min-h-12 min-w-0 w-full border border-neutral-300 px-3 py-3 text-base sm:text-sm" />
          </div>
          <input type="hidden" name="unit" value={unit}/>
          <div className="min-w-0 sm:w-40">
            <label htmlFor="catalog-size" className="mb-2 block text-xs text-neutral-600">{fr?"Côté le plus long max. (cm)":"Max longest side (in)"}</label>
            <input id="catalog-size" type="number" min="0.01" step="0.01" name="size" defaultValue={longest} placeholder={t("Any")} className="min-h-12 w-full border border-neutral-300 px-3 py-3 text-base sm:text-sm"/>
          </div>
          <div className="min-w-0 sm:w-44">
            <label htmlFor="catalog-sort" className="mb-2 block text-xs text-neutral-600">{fr?"Trier par":"Sort by"}</label>
            <select id="catalog-sort" className="min-h-12 w-full border border-neutral-300 bg-white px-2 py-3 text-base sm:text-sm" name="sort" defaultValue={sort}>
              <option value="default">{fr?"Ordre du catalogue":"Catalogue order"}</option>
              <option value="price-asc">{fr?"Prix croissant":"Price: low to high"}</option>
              <option value="price-desc">{fr?"Prix décroissant":"Price: high to low"}</option>
              <option value="size-asc">{fr?"Petits formats d’abord":"Smallest first"}</option>
            </select>
          </div>
        </>
      )}
      <button type="submit" className="col-span-2 min-h-12 border border-black bg-black px-6 py-3 text-sm text-white">{t("Search")}</button>
    </form>
  );
}
