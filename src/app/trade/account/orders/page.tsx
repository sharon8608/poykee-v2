import type {Metadata} from "next";
import Link from "next/link";
import {getLocale} from "@/lib/i18n/server";
import {listMyTradePurchases} from "@/lib/checkout/trade-history";
import {ORDER_LABELS} from "@/lib/checkout/model";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"My Poykee orders",robots:{index:false,follow:false}};
export default async function MyOrders(){
 const lang=await getLocale(),fr=lang==="fr",t=(en:string,french:string)=>fr?french:en,orders=await listMyTradePurchases();
 const status=(s:keyof typeof ORDER_LABELS)=>fr?({awaiting_method:"Paiement disponible",awaiting_transfer:"Virement attendu",paypal_pending:"PayPal en attente",paypal_creating:"Préparation PayPal",paypal_ready:"Paiement PayPal prêt",paypal_capturing:"Vérification en cours",paid:"Paiement reçu",paid_review:"Paiement reçu — à vérifier",cancelled:"Annulée"}[s]):ORDER_LABELS[s];
 return <main className="mx-auto max-w-6xl px-4 py-9 sm:px-8"><Link href="/trade/account" className="text-sm underline">← {t("My trade account","Mon compte professionnel")}</Link><h1 className="mt-4 text-4xl">{t("My Poykee orders","Mes commandes Poykee")}</h1><p className="mt-3 text-sm text-neutral-600">{t("Orders recorded by the new Poykee checkout. Marketplace and legacy transactions are not included.","Commandes enregistrées par le nouveau paiement Poykee. Les ventes historiques et les autres plateformes ne sont pas incluses.")}</p>
 {orders===null?<p role="status" className="mt-5 border p-4">{t("Order history is temporarily unavailable.","Historique temporairement indisponible.")}</p>:!orders.length?<p className="mt-5 border p-4">{t("No recorded orders yet.","Aucune commande enregistrée pour le moment.")}</p>:<div className="mt-6 grid gap-4 md:grid-cols-2">{orders.map(o=><article key={o.id} className="rounded border border-neutral-200 p-5"><div className="flex flex-wrap justify-between gap-2 text-xs"><time>{new Date(o.created_at).toLocaleDateString(fr?"fr-FR":"en-US")}</time><span className="rounded bg-neutral-100 px-2 py-1">{status(o.status)}</span></div><ul className="mt-4 space-y-1 text-sm">{o.item_names.filter(n=>typeof n==="string").map((n,i)=><li key={i}>{n}</li>)}</ul><p className="mt-4 text-xl font-medium">{new Intl.NumberFormat(fr?"fr-FR":"en-US",{style:"currency",currency:o.currency}).format(o.total_cents/100)}</p>{o.status==="paid"&&o.paid_at&&<p className="mt-1 text-xs">{t("Paid on","Payée le")} {new Date(o.paid_at).toLocaleDateString(fr?"fr-FR":"en-US")}</p>}<Link href={"/negotiation/"+o.session_id} className="mt-3 inline-flex min-h-11 items-center text-sm underline">{t("Order details","Détails de la commande")}</Link></article>)}</div>}
 </main>;
}
