import { getT } from "@/lib/i18n/server";
export default async function CatalogSearch({ query = "", category = "", min = "", max = "", filters = false }: {
  query?: string; category?: string; min?: string; max?: string; filters?: boolean;
}) {
  const t=await getT();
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
        </>
      )}
      <button type="submit" className="col-span-2 min-h-12 border border-black bg-black px-6 py-3 text-sm text-white">{t("Search")}</button>
    </form>
  );
}
