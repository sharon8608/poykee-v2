import type { Metadata } from "next";
import Link from "next/link";
import {requireAdmin} from "@/lib/auth/server";
import {browseSaleOpportunities} from "@/lib/inventory/sale-store";
import {canConfirmSaleRow,candidateLabel,channelLabels,flowLabels,groupSaleRows,marketplaceLabels,saleChannels,saleHref,salePath,salesFilters,syncLabels,validSalePhoto,type SaleChannel,type SaleRow} from "@/lib/inventory/sale-model";
import ConfirmGroup from "./confirm-group";

export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Opportunités de vente | Poykee",robots:{index:false,follow:false}};
const input="mt-1 block min-h-11 w-full rounded-md border border-neutral-300 bg-white px-3 text-sm";
const button="inline-flex min-h-11 items-center rounded-md border border-neutral-300 bg-white px-4 text-sm";

export default async function SaleOpportunities({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 await requireAdmin();
 const f=salesFilters(await searchParams);
 const global=f.channel==="global",channel=saleChannels[f.channel],opportunities=candidateLabel(f.channel);
 const result=await browseSaleOpportunities(f).catch(()=>null);
 const last=result?Math.max(1,Math.ceil(result.total/f.size)):1;
 const groups=groupSaleRows(result?.rows??[]);
 const folders=[...new Set(groups.flatMap(g=>g.folder?[g.folder]:[]))];
 return <main className="min-h-screen bg-neutral-50 p-4 text-neutral-950 sm:p-8">
  <div className="mx-auto max-w-7xl">
   <nav aria-label="Administration" className="flex flex-wrap gap-4 text-sm">
    <Link href="/poykee-admin/inventory/register" className="inline-flex min-h-11 items-center underline">← Inventaire physique</Link>
    <Link href="/poykee-admin" className="inline-flex min-h-11 items-center underline">Administration</Link>
   </nav>
   <h1 className="mt-2 text-3xl font-light sm:text-4xl">Opportunités de vente</h1>
   <p className="mt-2 max-w-3xl text-sm leading-6 text-neutral-700">{global?"Vérifie le stock une seule fois par dossier et retrouve les canaux envisagés pour chaque œuvre.":`Prépare les œuvres pour ${channel}, dossier par dossier.`} « Non retrouvée » signifie qu’aucune annonce correspondante n’a été retrouvée dans les sources contrôlées. Cela ne prouve pas que l’œuvre n’a jamais été publiée. Les statuts eBay et Etsy proviennent de relevés datés.</p>
   <p className="mt-1 max-w-3xl text-sm leading-6 text-neutral-700">La confirmation des œuvres cochées est commune aux trois canaux et reste dans le registre privé. Une vente documentée bloque les brouillons privés. Les quantités sur eBay, Poykee et Etsy ne sont pas synchronisées. Aucun bouton ne publie, ne modifie ni ne retire une annonce.</p>
   <nav aria-label="Canal de vente" className="mt-5 flex flex-wrap gap-2">
    {(Object.keys(saleChannels) as SaleChannel[]).map(key=><Link key={key} href={saleHref({...f,channel:key},1)} aria-current={f.channel===key?"page":undefined} className={button+(f.channel===key?" font-bold ring-2 ring-neutral-900":"")}>{saleChannels[key]}</Link>)}
   </nav>
   {result?.counts&&<dl aria-label="Synthèse du registre" className="mt-5 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
    {([[opportunities,result.counts.channel_candidates??(f.channel==="ebay_us"?result.counts.us_candidates:undefined)],["Déjà commercialisées",result.counts.listed_any],["Présence non vérifiée",result.counts.unconfirmed],["Brouillons préparés",result.counts.prepared],["Annonces actives sur plusieurs canaux",result.counts.multichannel_active],["Œuvres vendues documentées",result.counts.sold]] as const).map(([label,count])=>count===undefined?null:<div className="rounded border bg-white p-3" key={label}><dt className="text-neutral-600">{label}</dt><dd className="text-lg font-medium">{count.toLocaleString("fr-FR")}</dd></div>)}
   </dl>}
   <form method="get" action={salePath} className="my-5 grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
    <input type="hidden" name="channel" value={f.channel}/>
    <label className="text-sm">Pays du stock<select name="stock" className={input} defaultValue={f.country??""}><option value="">Tous</option><option value="IL">Israël</option><option value="FR">France</option></select></label>
    <label className="text-sm">Dossier<input name="folder" className={input} defaultValue={f.folder} maxLength={300} list="sale-folders" placeholder="Ex. PAINTINGS/Done"/><datalist id="sale-folders">{folders.map(folder=><option value={folder} key={folder}/>)}</datalist></label>
    <label className="text-sm">État<select name="state" className={input} defaultValue={f.state}>{Object.entries(flowLabels).map(([k,v])=><option value={k} key={k}>{k==="opportunity"?opportunities:v}</option>)}</select></label>
    <label className="text-sm">Par page<select name="limit" className={input} defaultValue={f.size}>{[25,50,100].map(n=><option key={n}>{n}</option>)}</select></label>
    <button className="min-h-11 w-fit rounded bg-neutral-950 px-5 text-sm text-white">Filtrer</button>
    <Link href={saleHref(salesFilters({channel:f.channel}),1)} className={button+" w-fit"}>Réinitialiser</Link>
   </form>
   {!result?<p role="alert" className="rounded border bg-white p-4">Le registre des opportunités ne répond pas. Aucune action effectuée.</p>:<>
    <p role="status" className="mb-3 text-sm text-neutral-600">{result.rows.length?<>Résultats {(f.page-1)*f.size+1} à {(f.page-1)*f.size+result.rows.length} sur {result.total}</>:<>Aucune œuvre sur cette page · {result.total} résultat(s)</>}</p>
    {groups.map(g=><section key={g.stock+":"+g.folder} className="mb-5 rounded-xl border bg-white p-4">
     <h2 className="break-words text-lg font-medium">{g.stock==="IL"?"Israël":"France"} · {g.folder||"Dossier non renseigné"}</h2>
     <ConfirmGroup returnTo={saleHref(f,f.page)} folder={g.folder} eligible={g.rows.some(canConfirmSaleRow)}>
      <div className="overflow-x-auto" role="region" aria-label="Œuvres du dossier" tabIndex={0}>
       <table className="w-full min-w-[820px] text-left text-sm">
        <thead className="bg-neutral-100"><tr>{["Sélection","Aperçu","Œuvre et présence","Technique, dimensions et époque","Prix de référence sourcés","Canaux envisagés","eBay USA","Poykee","Etsy","Brouillon privé"].map(x=><th className="p-2" key={x} scope="col">{x}</th>)}</tr></thead>
        <tbody>{g.rows.map(r=><tr className="border-b align-top" key={r.ref}>
         <td className="p-2">{canConfirmSaleRow(r)?<input className="size-5" type="checkbox" name="refs" value={r.ref} aria-label={"Sélectionner "+r.ref}/>:<span aria-label="Non sélectionnable">—</span>}</td>
         <td className="p-2"><Thumbnail value={r.photo}/></td>
         <th className="max-w-56 p-2 font-medium" scope="row">{r.sold&&<span className="mb-1 inline-flex rounded border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-900">Vendue · non sélectionnable</span>}<div>{r.titre||"Sans titre renseigné"}</div><div className="mt-1 text-xs font-normal">{r.ref} · {r.state==="opportunity"?opportunities:flowLabels[r.state]}</div>
          <div className="mt-1 text-xs font-normal">{r.sold?"Disponibilité à la vente : non (vente documentée)":r.availability==="confirmed"?"Présence physique confirmée":"Présence physique non vérifiée"}{r.confirmed_at?" · "+r.confirmed_at.slice(0,10):""}</div>
          {!r.sold&&r.sync_state&&<div className="mt-1 text-xs font-normal text-neutral-700">{syncLabels[r.sync_state]}</div>}
         </th>
         <td className="min-w-36 p-2 text-xs"><dl className="space-y-1">{[["Technique",r.technique],["Dimensions",r.dimensions],["Époque",r.period]].map(([label,v])=><div key={label}><dt className="inline text-neutral-600">{label} : </dt><dd className="inline">{v||"Non renseigné"}</dd></div>)}</dl></td>
         <td className="min-w-40 p-2 text-xs"><PriceEvidence row={r}/></td>
         <td className="p-2 text-xs"><EligibleChannels row={r}/>{r.active_channels&&r.active_channels.length>1&&<p className="mt-1 text-neutral-700">Actives relevées : {r.active_channels.map(key=>marketplaceLabels[key]).join(", ")}</p>}</td>
         <td className="p-2 text-xs">{channelLabels[r.ebay_us]}</td><td className="p-2 text-xs">{channelLabels[r.poykee]}</td><td className="p-2 text-xs">{channelLabels[r.etsy]}</td>
         <td className="p-2"><DraftPreview row={r} channel={global?null:channel}/></td>
        </tr>)}</tbody>
       </table>
      </div>
     </ConfirmGroup>
    </section>)}
    {result.total>0&&<nav aria-label="Pagination" className="mt-4 flex flex-wrap items-center gap-3">
     {f.page>1&&<Link href={saleHref(f,Math.min(last,f.page-1))} className={button}>Précédente</Link>}
     <span className="text-sm">Page {f.page} sur {last}</span>
     {f.page<last&&<Link href={saleHref(f,f.page+1)} className={button}>Suivante</Link>}
    </nav>}
   </>}
  </div>
 </main>;
}
function Thumbnail({value}:{value?:string|null}){
 const src=validSalePhoto(value);
 if(!src)return <span className="block min-w-20 text-xs text-neutral-600">Aucun aperçu vérifié</span>;
 // eslint-disable-next-line @next/next/no-img-element -- only a bounded inline JPEG already in the private register
 return <img src={src} width={74} height={74} loading="lazy" alt="Aperçu du stock" className="size-[74px] rounded border object-contain"/>;
}
function EligibleChannels({row}:{row:SaleRow}){
 if(row.sold||row.state==="sold")return <span>Vente documentée</span>;
 if(row.eligible_channels==null)return <span>Non renseigné</span>;
 if(!row.eligible_channels.length)return <span>Aucun canal retenu dans les sources</span>;
 return <ul className="flex min-w-28 flex-wrap gap-1">{row.eligible_channels.map(key=><li key={key} className="rounded border bg-neutral-50 px-2 py-1">{marketplaceLabels[key]}</li>)}</ul>;
}
function DraftPreview({row,channel}:{row:SaleRow;channel:string|null}){
 const d=row.draft;
 if(row.sold||row.state==="sold")return <p className="min-w-36 text-xs">Aucun brouillon actif · vente documentée.</p>;
 if(row.sync_state==="sale_hold"||row.sync_state==="conflict")return <p className="min-w-36 text-xs">{syncLabels[row.sync_state]}.</p>;
 if(row.draft_state==="blocked"||!d)return <div className="min-w-40 text-xs text-neutral-600"><strong>Brouillon bloqué</strong>{row.blocked_reason&&<p className="mt-1">{row.blocked_reason}</p>}</div>;
 return <details className="min-w-40 text-xs">
  <summary className="cursor-pointer font-medium underline">{row.draft_state==="pending_confirmation"?"Aperçu"+(channel?" "+channel:" privé")+" · présence à confirmer":"Aperçu du brouillon"+(channel?" "+channel:" privé")}</summary>
  <div className="mt-2 max-w-sm space-y-2 rounded border bg-neutral-50 p-3">
   <p><strong>{d.title}</strong></p>
   {d.photo&&d.photo!==row.photo&&<Thumbnail value={d.photo}/>}
   {d.description?<p className="whitespace-pre-wrap">{d.description}</p>:<p className="text-neutral-600">Aucune description source : champ laissé vide.</p>}
   {d.description_source&&<p className="text-neutral-600">Source description : {d.description_source}</p>}
   {d.reference_price!=null&&d.reference_price!==""?<p>Prix de référence : {d.reference_price} {d.currency||"devise non renseignée"}{d.price_source?" · "+d.price_source:""}.</p>:<p>{channel?`Prix ${channel} non fixé.`:"Prix non fixé."}</p>}
   {row.draft_state==="pending_confirmation"&&<p className="font-medium">Présence physique à confirmer avant de considérer ce brouillon prêt.</p>}
   {row.blocked_reason&&<p className="text-neutral-600">{row.blocked_reason}</p>}
   <p className="text-neutral-600">Aperçu interne · non publié.</p>
  </div>
 </details>;
}

function PriceEvidence({row}:{row:SaleRow}){
 const prices=row.prices?.filter(p=>p.price!=null&&p.price!=="")??[];
 if(!prices.length)return <p className="text-neutral-600">Aucun prix de référence attesté</p>;
 return <ul className="space-y-2">{prices.map((p,i)=><li key={i} className="border-l pl-2">
  <strong>{p.price} {p.currency||"devise non renseignée"}</strong>
  <div className="text-neutral-600">{[p.channel,p.market,p.date,p.source].filter(Boolean).join(" · ")||"Source et date non renseignées"}</div>
 </li>)}</ul>;
}
