import type {Metadata} from "next";
import Link from "next/link";
import {redirect} from "next/navigation";
import {requireAdmin,tradePortalEnabled,tradeWritesEnabled} from "@/lib/auth/server";
import {getLiveProducts} from "@/lib/catalog";
import {readPrivateFloor,savePrivateFloor} from "@/lib/concierge/request-store";
export const metadata:Metadata={title:"Private minimum prices",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
async function saveFloor(data:FormData){
  "use server";
  await requireAdmin();
  const id=String(data.get("id")??"");
  const ok=await savePrivateFloor(id,String(data.get("amount")??""),String(data.get("currency")??""));
  redirect("/poykee-admin/trade/pricing?"+new URLSearchParams({id,save:ok?"saved":"error"}).toString());
}
export default async function PricingPage({searchParams}:{searchParams:Promise<{id?:string;q?:string;save?:string}>}){
  await requireAdmin();
  if(!tradePortalEnabled()) redirect("/poykee-admin/trade");
  const {id,q,save}=await searchParams;
  const search=typeof q==="string"?q.trim().slice(0,120):"";
  const catalog=(id||search)?await getLiveProducts().catch(()=>null):[];
  const product=catalog?.find(p=>p.id===id);
  const matches=catalog&&search?catalog.filter(p=>[p.name,p.sku,p.id].some(v=>v.toLowerCase().includes(search.toLowerCase()))).slice(0,25):[];
  let error=false;
  let floor:Awaited<ReturnType<typeof readPrivateFloor>>=null;
  try{if(product)floor=await readPrivateFloor(product.id);}catch{error=true;}
  return <main className="min-h-screen bg-[#f8f7f4] px-4 py-8 text-neutral-950 sm:px-6">
    <div className="mx-auto max-w-4xl">
      <Link href="/poykee-admin/trade" className="inline-flex min-h-11 items-center text-sm underline">← Back to trade enquiries</Link>
      <h1 className="mt-3 text-3xl font-light sm:text-4xl">Private minimum prices</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-600">These rules are only for internal negotiation review. They never change public listing prices, never confirm physical availability, and are never visible to buyers.</p>
      <form method="get" className="mt-6 flex flex-col gap-2 sm:flex-row"><input aria-label="Search product title, SKU or ID" name="q" defaultValue={search} maxLength={120} placeholder="Search title, SKU or product ID" className="min-h-12 min-w-0 flex-1 rounded border border-neutral-300 bg-white px-3 text-base"/><button className="min-h-12 rounded bg-[#344d40] px-5 text-white">Search</button></form>
      {catalog===null&&<p role="alert" className="mt-4 rounded border bg-white p-4">Catalog unavailable.</p>}
      {search&&catalog&&<div className="mt-4 space-y-2">{matches.length?matches.map(work=><Link key={work.id} href={"/poykee-admin/trade/pricing?id="+encodeURIComponent(work.id)} className="block min-w-0 rounded border border-neutral-200 bg-white p-4"><p className="break-words font-medium">{work.name}</p><p className="mt-1 break-all text-xs text-neutral-600">Ref: {work.sku||work.id} · {work.price>0?"USD "+work.price.toFixed(2):"price on request"}</p></Link>):<p className="text-sm text-neutral-600">No published catalog matches.</p>}</div>}
      {id&&!product&&catalog&&<p className="mt-5 rounded border bg-white p-4">Product is no longer in the published catalog.</p>}
      {product&&<section className="mt-6 rounded-lg border border-[#c6d2c7] bg-white p-5">
        {save&&<p role="status" className="mb-3 rounded bg-[#e6ebe4] p-3 text-sm">{save==="saved"?"Private minimum saved. Public price unchanged.":"Unable to save private minimum."}</p>}
        <h2 className="break-words text-xl font-medium">{product.name}</h2>
        <p className="mt-2 break-all text-sm text-neutral-600">Ref: {product.sku||product.id} · public price: {product.price>0?"USD "+product.price.toFixed(2):"price on request"}</p>
        {error?<p role="alert" className="mt-4">Private rule unavailable. No value was assumed.</p>:<form action={saveFloor} className="mt-5 space-y-4">
          <input type="hidden" name="id" value={product.id}/>
          <p className="text-sm">{floor?"Existing rule: "+floor.currency+" "+(floor.floor_cents/100).toFixed(2)+" (private)":"No minimum configured; human review required."}</p>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3"><label className="min-w-0 text-sm font-medium">Private minimum<input name="amount" min="0.01" max="1000000" step="0.01" type="number" required defaultValue={floor?(floor.floor_cents/100).toFixed(2):""} className="mt-2 min-h-12 w-full rounded border border-neutral-300 px-3 text-base"/></label><label className="text-sm font-medium">Currency<select name="currency" defaultValue={floor?.currency??"USD"} className="mt-2 block min-h-12 rounded border border-neutral-300 px-3 text-base"><option>USD</option><option>EUR</option></select></label></div>
          <button disabled={!tradeWritesEnabled()} className="min-h-12 w-full rounded bg-[#344d40] px-4 text-white disabled:opacity-50">Save private minimum only</button>
        </form>}
        <p className="mt-4 text-sm leading-6 text-neutral-600">Private minimums do not confirm availability. Use the verified stock register and quote check once the inventory is connected.</p>
      </section>}
    </div>
  </main>;
}
