"use client";
import { useT, useLocale } from "@/components/LocaleProvider";

import { useState, useRef, type FormEvent } from "react";
import { tradeEmail, type QuoteArtwork, type TradeRequest } from "@/lib/concierge/trade";

const field = "mt-1 block min-h-12 min-w-0 w-full rounded border border-neutral-300 bg-white px-3 py-2 text-base focus:border-[#171717] focus:outline-none focus:ring-2 focus:ring-[#d6d6d6]";
export default function TradeRequestForm({ works, request, blocked, canSave = false, bankRequested = false }: { works: QuoteArtwork[]; request: string; blocked: boolean; canSave?: boolean; bankRequested?:boolean }) {
  const t=useT(),fr=useLocale()==="fr";
  const [bank,setBank]=useState(bankRequested);
  const bankNote="Professional payment preference: bank transfer (subject to Poykee approval and a confirmed invoice).";
  const [form, setForm] = useState<TradeRequest>({ business: "", country: "", website: "", quantity: works.length ? String(works.length) : "", budget: "", currency: "USD", interests: request, notes: "" });
  const [draft, setDraft] = useState<ReturnType<typeof tradeEmail> | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [saved, setSaved] = useState(false);
  const requestKey = useRef("");
  async function saveRequest() {
    if (!canSave || !draft || blocked || saving || saved) return;
    setSaving(true); setSaveMessage("");
    try {
      if (!requestKey.current) requestKey.current = crypto.randomUUID();
      const response = await fetch("/api/trade/requests", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestKey: requestKey.current, itemIds: works.map(work=>work.id), form:{...form,notes:[bank?bankNote:"",form.notes].filter(Boolean).join(" ").slice(0,500)} }),
      });
      const result = await response.json();
      if (!response.ok) {
        setSaveMessage(typeof result.error === "string" ? result.error : t("Unable to save request."));
        return;
      }
      setSaved(true); setSaveMessage(t("Request saved to your trade account. No email or order was created."));
    } catch { setSaveMessage(t("Request could not be saved. Please retry or copy the enquiry.")); }
    finally { setSaving(false); }
  }
  function update(key: keyof TradeRequest, value: string) {
    if (saving) return;
    setForm(previous => ({ ...previous, [key]: value }));
    setDraft(null); setCopied(false); setCopyError(false); setSaved(false); setSaveMessage(""); requestKey.current = "";
  }
  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked) return;
    setDraft(tradeEmail({...form,notes:[bank?bankNote:"",form.notes].filter(Boolean).join(" ").slice(0,500)}, works));
    setCopied(false); setCopyError(false);
  }
  async function copy() {
    if (!draft) return;
    try { await navigator.clipboard.writeText(draft.subject + "\n\n" + draft.body); setCopied(true); }
    catch { setCopyError(true); }
  }
  return <div className="min-w-0">
    <form onSubmit={prepare} className="grid min-w-0 gap-4 rounded-lg border border-neutral-200 bg-white p-4 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="min-w-0 text-sm font-medium">{t("Business or shop name")} <span aria-hidden="true">*</span>
          <input className={field} required maxLength={120} value={form.business} onChange={event => update("business",event.target.value)} autoComplete="organization" />
        </label>
        <label className="min-w-0 text-sm font-medium">{t("Country")} <span aria-hidden="true">*</span>
          <input className={field} required maxLength={80} value={form.country} onChange={event => update("country",event.target.value)} autoComplete="country-name" />
        </label>
      </div>
      <label className="min-w-0 text-sm font-medium">{t("Website or social profile (optional)")}
        <input className={field} maxLength={150} value={form.website} onChange={event => update("website",event.target.value)} autoComplete="url" placeholder={t("Website or Instagram name")} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="min-w-0 text-sm font-medium">{t("Number of works wanted")} <span aria-hidden="true">*</span>
          <input type="number" min="1" max="1000" className={field} required value={form.quantity} onChange={event => update("quantity",event.target.value)} inputMode="numeric" />
        </label>
        <fieldset className="min-w-0">
          <legend className="text-sm font-medium">{t("Target budget per work (optional)")}</legend>
          <div className="flex gap-2">
            <input aria-label={t("Budget amount")} type="number" min="0.01" step="0.01" max="1000000" inputMode="decimal" className={field+" flex-1"} value={form.budget} onChange={event => update("budget",event.target.value)} placeholder={t("Amount")} />
            <select aria-label={t("Budget currency")} className={field+" !w-auto shrink-0"} value={form.currency} onChange={event => update("currency",event.target.value)}><option>USD</option><option>EUR</option></select>
          </div>
        </fieldset>
      </div>
      <label className="min-w-0 text-sm font-medium">{t("What are you looking for?")}
        <textarea className={field} rows={4} maxLength={500} value={form.interests} onChange={event => update("interests",event.target.value)} placeholder={t("Subject, size, technique, period, framed or unframed…")} />
      </label>
      <label className="min-w-0 text-sm font-medium">{t("Additional notes or proposed lot price (optional)")}
        <textarea className={field} rows={3} maxLength={500} value={form.notes} onChange={event => update("notes",event.target.value)} />
      </label>
      <label className="flex items-start gap-3 border border-neutral-200 bg-neutral-50 p-4 text-sm"><input className="mt-1" type="checkbox" checked={bank} disabled={saving} onChange={e=>{setBank(e.target.checked);setDraft(null);setSaved(false);setSaveMessage("");requestKey.current="";}}/><span><strong>{fr?"Demander un virement bancaire professionnel":"Request professional bank transfer"}</strong><span className="mt-1 block text-xs leading-5 text-neutral-600">{fr?"Sous réserve de validation de votre entreprise, du stock et du montant final. Les coordonnées bancaires ne sont pas affichées ici.":"Subject to business, stock and final amount confirmation. Bank details are not displayed here."}</span></span></label>
      <button type="submit" disabled={blocked} className="min-h-12 w-full rounded bg-[#171717] px-5 py-3 font-medium text-white hover:bg-[#000000] disabled:opacity-50">{t("Prepare enquiry")}</button>
      <p className="text-sm leading-6 text-neutral-600">{t("Nothing is sent automatically. Poykee will confirm availability and trade terms personally.")}</p>
    </form>
    {draft && <section aria-live="polite" className="mt-5 min-w-0 rounded-lg border border-[#d6d6d6] bg-[#f3f3f3] p-4 sm:p-6">
      <h2 className="text-xl font-medium">{t("Your enquiry is ready")}</h2>
      <p className="mt-2 text-sm text-neutral-600">{t("Review your draft and open it in your email app, or copy it. No order or price is confirmed.")}</p>
      <textarea readOnly aria-label={t("Prepared trade enquiry")} rows={10} className={field+" mt-4 text-sm"} value={draft.subject+"\n\n"+draft.body} />
      <div className="mt-4 flex flex-wrap gap-3">
        <a className="inline-flex min-h-12 items-center rounded bg-[#171717] px-4 py-2 text-sm font-medium text-white" href={`mailto:poykeeart@gmail.com?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`}>{t("Open email draft")}</a>
        <button type="button" onClick={copy} className="min-h-12 rounded border border-[#171717] px-4 text-sm font-medium">{copied ? t("Copied") : t("Copy enquiry")}</button>
      </div>
      {canSave && <div className="mt-4 border-t border-[#d6d6d6] pt-4">
        <button type="button" disabled={saving || saved} onClick={saveRequest} className="min-h-12 rounded bg-[#171717] px-4 text-sm font-medium text-white disabled:opacity-60">{saving ? t("Saving…") : saved ? t("Request saved") : t("Submit to my trade account")}</button>
        {saveMessage && <p role="status" className="mt-3 text-sm">{saveMessage}</p>}
        {saved && <a href="/trade/account" className="mt-3 inline-flex min-h-11 items-center text-sm underline">{t("View my requests")}</a>}
      </div>}
      {copyError && <p className="mt-3 text-sm">{t("Please select and copy the text above.")}</p>}
    </section>}
  </div>;
}
