export default function CatalogSearch({ query = "", category = "", min = "", max = "", filters = false }: {
  query?: string; category?: string; min?: string; max?: string; filters?: boolean;
}) {
  return (
    <form action="/products" method="GET" className="flex flex-wrap items-end gap-3">
      {category && <input type="hidden" name="category" value={category} />}
      <div className="min-w-[220px] flex-1">
        <label htmlFor="catalog-query" className="mb-2 block text-xs uppercase tracking-wider text-neutral-600">Search the collection</label>
        <input id="catalog-query" type="search" name="q" defaultValue={query} maxLength={150}
          placeholder="Artist, landscape, 19th century, reference…"
          className="w-full border border-neutral-300 px-4 py-3 text-sm focus:border-black focus:outline-none" />
      </div>
      {filters && (
        <>
          <div className="w-28">
            <label htmlFor="catalog-min" className="mb-2 block text-xs text-neutral-600">Min price ($)</label>
            <input id="catalog-min" type="number" name="min" min="0" step="0.01" defaultValue={min} placeholder="0"
              className="w-full border border-neutral-300 px-3 py-3 text-sm" />
          </div>
          <div className="w-28">
            <label htmlFor="catalog-max" className="mb-2 block text-xs text-neutral-600">Max price ($)</label>
            <input id="catalog-max" type="number" name="max" min="0" step="0.01" defaultValue={max} placeholder="Any"
              className="w-full border border-neutral-300 px-3 py-3 text-sm" />
          </div>
        </>
      )}
      <button type="submit" className="border border-black bg-black px-6 py-3 text-sm text-white">Search</button>
    </form>
  );
}
