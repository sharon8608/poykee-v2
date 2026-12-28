import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/server";
import { browseRegister, historyFor, trustedInventoryPhotoHost } from "@/lib/inventory/register-store";
import { availabilityLabels, commercializationLabels, marketplaces, photoUrl, registerFilters, registerUrl, registerStatusFilters, statuses, stockStatusLabels } from "@/lib/inventory/register-v2";
import CorrectionPanel from "./correction-panel";
import {InlineInventoryField} from "./inline-inventory-field";
import { inventoryPath, missingLabels, verifiedOfferUrl } from "@/lib/inventory/browse-model";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title:"Inventaire physique | Poykee", robots:{index:false,follow:false} };
const input = "mt-1 block min-h-11 w-full rounded-md border border-neutral-300 bg-white px-3 text-sm";
const button = "inline-flex min-h-11 items-center justify-center rounded-md border border-neutral-300 bg-white px-4 text-sm font-medium";
const field = (v?:string|null)=>v || "Non renseigné";

export default async function RegisterPage({searchParams}:{
  searchParams:Promise<Record<string,string|string[]|undefined>>;
}) {
  await requireAdmin();
  const f=registerFilters(await searchParams);
  const data=await browseRegister(f).catch(()=>null);
  const edit=data?.rows.find(r=>r.ref===f.ref&&r.can_correct);
  const history=edit ? await historyFor(edit.ref).catch(()=>null) : null;
  const supabaseHost=trustedInventoryPhotoHost();
  const folders=[...new Set(data?.rows.flatMap(r=>r.folder?[r.folder]:[])??[])].sort();
  const last=data ? Math.max(1,Math.ceil(data.total/f.limit)) : 1;
  const end=data?.rows.length ? (f.page-1)*f.limit+data.rows.length : 0;
  return <main className="min-h-screen bg-neutral-50 p-4 text-neutral-950 sm:p-8">
    <div className="mx-auto max-w-7xl">
      <nav className="flex flex-wrap gap-x-5 text-sm" aria-label="Administration">
        <Link className="inline-flex min-h-11 items-center underline" href="/poykee-admin">← Administration</Link>
        <Link className="inline-flex min-h-11 items-center underline" href="/poykee-admin/inventory/opportunites">Opportunités de vente</Link>
        <Link className="inline-flex min-h-11 items-center underline" href="/poykee-admin/inventory">Import du Mac et simulation</Link>
        <Link className="inline-flex min-h-11 items-center underline" href="/poykee-admin/listings">Gestion multicanal</Link>
      </nav>
      <h1 className="mt-2 text-3xl font-light sm:text-4xl">Inventaire physique</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-neutral-600">Consulte les références du Mac, leur emplacement, les annonces associées et les informations à compléter. Un lien d’annonce ne confirme pas que la pièce est disponible physiquement.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link href={registerUrl(registerFilters({stock:"IL",status:"needs_information"}),1)} className={button}>Informations à compléter · Israël</Link>
        <Link href={registerUrl(registerFilters({status:"needs_information"}),1)} className={button}>Informations à compléter · Tous les stocks</Link>
      </div>
      <p className="mt-3 text-sm text-neutral-600">Saisis les informations dans la ligne : elles sont enregistrées quand tu quittes le champ. La référence du registre ne change jamais. Les corrections et retours sont conservés dans l’historique. Remplir ces champs ne confirme ni le stock ni une mise en vente.</p>
      {f.status==="needs_information"&&<p className="mt-3 text-sm text-neutral-600">Fiches privées à compléter. Ce filtre ne confirme ni le prix, ni la disponibilité physique, ni la mise en vente.</p>}
      <form action={inventoryPath} method="get" className="my-6 grid items-end gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm font-medium">Rechercher <input className={input} name="q" defaultValue={f.query} maxLength={120} placeholder="Référence, titre, emplacement…"/></label>
        <label className="text-sm font-medium">Stock physique <select className={input} name="stock" defaultValue={f.country ?? ""}><option value="">Tous les stocks</option><option value="IL">Israël</option><option value="FR">France</option></select></label>
        <label className="text-sm font-medium">Champ manquant <select className={input} name="missing" defaultValue={f.missing ?? ""}><option value="">Tous les cas</option>{Object.entries(missingLabels).filter(([key])=>key!=="physical_reference"||data?.reviewV3).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        <label className="text-sm font-medium">Dossier <input className={input} name="folder" defaultValue={f.folder} maxLength={160} list="inventory-folder-suggestions" placeholder="Ex. PAINTINGS/Done"/><datalist id="inventory-folder-suggestions">{folders.map(k=><option key={k} value={k}/>)}</datalist></label>
        <label className="text-sm font-medium">État de la fiche <select className={input} name="status" defaultValue={f.status??""}><option value="">Tous</option>{Object.entries(registerStatusFilters).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <label className="text-sm font-medium">Plateforme <select className={input} name="marketplace" defaultValue={f.marketplace??""}><option value="">Toutes</option>{Object.entries(marketplaces).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <label className="text-sm font-medium">Disponibilité physique <select className={input} name="availability" defaultValue={f.availability??""}><option value="">Toutes</option>{Object.entries(availabilityLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        {(data?.reviewV3||f.stockStatus)&&<label className="text-sm font-medium">Statut du stock <select className={input} name="stock_status" defaultValue={f.stockStatus??""}><option value="">Tous</option>{Object.entries(stockStatusLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
        {(data?.reviewV3||f.commercialization)&&<label className="text-sm font-medium">Commercialisation <select className={input} name="commercialization" defaultValue={f.commercialization??""}><option value="">Toutes</option>{Object.entries(commercializationLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
        <label className="text-sm font-medium">Par page <select className={input} name="limit" defaultValue={f.limit}>{[25,50,100,200].map(n=><option key={n}>{n}</option>)}</select></label>
        <button className="min-h-11 rounded-md bg-neutral-950 px-4 text-sm font-medium text-white">Filtrer</button>
        <Link href={inventoryPath} className={button}>Réinitialiser</Link>
      </form>
      {edit && <CorrectionPanel key={edit.ref} rowRef={edit.ref} events={history} allowPhysicalReference={!!data?.reviewV3}/>}
      {!data ? <p role="alert" className="rounded-xl border bg-white p-5 text-sm">Le registre importé n’est pas disponible pour le moment. Aucune écriture effectuée.</p>
      : <>
        <p className="mb-3 text-sm text-neutral-600" role="status">{end ? <>Résultats {(f.page-1)*f.limit+1} à {end} sur {data.total}</> : <>Aucune œuvre sur cette page · {data.total} résultat(s)</>}</p>
        {data.rows.length>0&&<div className="overflow-x-auto rounded-xl border bg-white" role="region" aria-label="Œuvres du registre" tabIndex={0}>
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="bg-neutral-100"><tr>{["Œuvre et référence","Stock et emplacement","Informations","Annonces et prix observés","Photos","À compléter"].map(h=><th key={h} scope="col" className="p-3">{h}</th>)}</tr></thead>
            <tbody>{data.rows.map(r=><tr key={r.ref} className="border-t align-top">
              <th scope="row" className="max-w-64 p-3 font-medium"><div>{r.titre||"Sans titre renseigné"}</div><div className="mt-1 text-xs font-normal text-neutral-600">{r.ref}</div>{r.readiness&&<div className="mt-1 text-xs font-normal text-neutral-600">{statuses[r.readiness]??r.readiness}</div>}{r.needs_information&&r.readiness!=="ready"&&<div className="mt-1 text-xs font-medium">Informations à compléter</div>}{r.commercialization&&<div className="mt-1 text-xs font-normal">{commercializationLabels[r.commercialization]}</div>}{r.can_correct&&<Link className="mt-2 inline-block underline" href={registerUrl(f,f.page,r.ref)+"#correction"}>Corriger / historique</Link>}</th>
              <td className="max-w-52 break-words p-3"><p>{r.stock==="IL"?"Israël":r.stock==="FR"?"France":r.stock}</p><p className="mt-1 text-xs text-neutral-600">{field(r.emplacement)}</p>{r.folder&&r.folder!==r.emplacement&&<p className="text-xs">{r.folder}</p>}<p className="mt-2 text-xs">Statut du stock : {r.stock_status ? stockStatusLabels[r.stock_status] : "À vérifier"}</p></td>
              <td className="p-3">
                <dl className="space-y-1">{[[ "Artiste",r.artist ],["Support",r.support],["Signature",r.signature],["État",r.condition],...(!r.can_correct?[["Époque",r.period],["Technique",r.technique],["Dimensions",r.dimensions],["Référence physique",r.physical_reference]]:[])].map(([l,v])=><div key={l}><dt className="inline text-neutral-600">{l} : </dt><dd className="inline">{field(v)}</dd></div>)}</dl>
                {r.can_correct&&<div className="grid gap-1">
                  <InlineInventoryField rowRef={r.ref} field="dimensions" initialValue={r.dimensions}/>
                  <InlineInventoryField rowRef={r.ref} field="technique" initialValue={r.technique}/>
                  <InlineInventoryField rowRef={r.ref} field="period" initialValue={r.period}/>
                  {data.reviewV3&&<InlineInventoryField rowRef={r.ref} field="physical_reference" initialValue={r.physical_reference}/>}
                </div>}
              </td>
              <td className="p-3">{!r.offers.length?<span className="text-neutral-600">Aucun lien établi</span>:<ul className="space-y-1">{r.offers.map((o,i)=>{const href=verifiedOfferUrl(o.url??null);const label=[o.canal,o.compte,o.marche,o.id_offre].filter(Boolean).join(" · ");return <li key={o.canal+":"+o.id_offre+":"+i}>{href?<a href={href} target="_blank" rel="noopener noreferrer" className="underline" title={o.titre??undefined}>{label}</a>:<span>{label}</span>}{o.prices?.length?<ul className="mt-1 space-y-1 border-l pl-2 text-xs">{o.prices.map((p,j)=><li key={j}><strong>{p.price!==null&&p.price!==undefined&&p.price!==""?[p.price,p.currency||"devise non renseignée"].join(" "):"Prix non renseigné"}</strong>{p.date&&<> · {p.date}</>}{p.source&&<> · {p.source}</>}{p.scope&&<> · {p.scope}</>}</li>)}</ul>:<p className="text-xs text-neutral-600">Aucun prix attesté</p>}</li>})}</ul>}</td>
              <td className="p-3"><PhotoCell photos={r.photos??[]} supabaseHost={supabaseHost}/></td>
              <td className="p-3">{r.missing.length ? <ul className="space-y-1">{[...new Set(r.missing)].map(m=><li key={m}>{Object.hasOwn(missingLabels,m)?missingLabels[m as keyof typeof missingLabels]:m}</li>)}</ul>:<span className="text-neutral-600">Aucun champ signalé</span>}</td>
            </tr>)}</tbody>
          </table>
        </div>}
        {data.total>0&&<nav aria-label="Pagination" className="mt-5 flex flex-wrap items-center gap-3">
          {f.page>1&&<Link href={registerUrl(f,Math.min(last,f.page-1))} className={button}>Précédente</Link>}
          <span className="text-sm text-neutral-600">Page {f.page} sur {last}</span>
          {f.page<last&&<Link href={registerUrl(f,f.page+1)} className={button}>Suivante</Link>}
        </nav>}
      </>}
    </div>
  </main>;
}

function PhotoCell({photos,supabaseHost}:{photos:{url:string;source:string|null}[];supabaseHost?:string}){
 const allowed=photos.flatMap(p=>{const url=photoUrl(p.url,supabaseHost);return url?[{...p,url}]:[];});
 if(!allowed.length)return <span className="text-xs text-neutral-600">Aucune photo vérifiée accessible</span>;
 return <div className="flex min-w-24 flex-wrap gap-2">{allowed.slice(0,2).map(({url,source},i)=><figure key={i}>
   {/* eslint-disable-next-line @next/next/no-img-element -- approved existing previews only; no Next remote optimizer */}
   <img src={url} loading="lazy" alt="Aperçu de l’œuvre" width={76} height={76} referrerPolicy="no-referrer" className="h-[76px] w-[76px] rounded border object-contain"/>
   {source&&<figcaption className="max-w-24 text-xs text-neutral-600">{source}</figcaption>}
 </figure>)}{allowed.length>2&&<span className="text-xs">+{allowed.length-2} autre(s) · aperçu limité</span>}</div>;
}
