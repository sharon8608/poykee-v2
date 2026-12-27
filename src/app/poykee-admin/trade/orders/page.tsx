import type {Metadata} from "next";
import Link from "next/link";
import {requireAdmin} from "@/lib/auth/server";
import {negotiatedCheckoutEnabled} from "@/lib/checkout/flags";
import {adminOrderQueue} from "@/lib/checkout/store";
import {ORDER_LABELS} from "@/lib/checkout/model";
import {displayMoney} from "@/lib/concierge/negotiation-model";
import {paymentReference} from "@/lib/checkout/paypal-model";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Negotiated orders",robots:{index:false,follow:false}};
export default async function OrdersPage(){
  await requireAdmin();
  const enabled=negotiatedCheckoutEnabled(),orders=enabled?await adminOrderQueue():null;
  return <main className="min-h-screen bg-[#f8f7f4] px-4 py-8 text-neutral-950 sm:px-6"><div className="mx-auto max-w-6xl">
    <Link href="/poykee-admin/trade" className="inline-flex min-h-11 items-center text-sm underline">← Trade administration</Link>
    <h1 className="mt-3 text-3xl font-light sm:text-4xl">Negotiated orders</h1><p className="mt-3 text-sm text-neutral-600">Fixed negotiated totals, payment methods and actual payment status. A payment request is not a paid order.</p>
    {!enabled?<p className="mt-6 rounded border bg-white p-4 text-sm">Negotiated checkout is disabled. Complete isolated payment testing and stock reconciliation before activation.</p>:orders===null?<p className="mt-6 rounded border bg-white p-4 text-sm">Order queue unavailable.</p>:orders.length===0?<p className="mt-6 rounded border bg-white p-4 text-sm">No orders yet.</p>:<div className="mt-6 grid gap-3 md:grid-cols-2 lg:grid-cols-3">{orders.map(order=><Link key={order.id} href={"/poykee-admin/trade/negotiations/"+order.session_id} className="min-w-0 rounded border border-neutral-200 bg-white p-4 hover:border-[#344d40]">
      <p className="break-all text-xs text-neutral-600">{paymentReference(order.id)}</p><p className="mt-2 text-xl font-medium">{displayMoney(order.total_cents,order.currency)}</p>
      <p className="mt-2 text-sm font-medium text-[#496254]">{ORDER_LABELS[order.status]}</p>
      <p className="mt-2 text-sm text-neutral-600">{order.profile==="trade"?"Professional":"Private buyer"} · {order.method==="bank_transfer"?"Bank transfer":order.method==="paypal"?"PayPal":"No method selected"}</p><p className="mt-2 text-xs text-neutral-600">{(order.paid_at??order.created_at).slice(0,10)}</p>
    </Link>)}</div>}
  </div></main>;
}
