"use client";

import { useState, useRef, type FormEvent } from "react";
import { tradeEmail, type QuoteArtwork, type TradeRequest } from "@/lib/concierge/trade";

const field = "mt-1 block min-h-12 min-w-0 w-full rounded border border-neutral-300 bg-white px-3 py-2 text-base focus:border-[#344d40] focus:outline-none focus:ring-2 focus:ring-[#c6d2c7]";
export default function TradeRequestForm({ works, request, blocked, canSave = false }: { works: QuoteArtwork[]; request: string; blocked: boolean; canSave?: boolean }) {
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
        body: JSON.stringify({ requestKey: requestKey.current, itemIds: works.map(work=>work.id), form }),
      });
      const result = await response.json();
      if (!response.ok) {
        setSaveMessage(typeof result.error === "string" ? result.error : "Unable to save request.");
        return;
      }
      setSaved(true); setSaveMessage("Request saved to your trade account. No email or order was created.");
    } catch { setSaveMessage("Request could not be saved. Please retry or copy the enquiry."); }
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
    setDraft(tradeEmail(form, works));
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
        <label className="min-w-0 text-sm font-medium">Business or shop name <span aria-hidden="true">*</span>
          <input className={field} required maxLength={120} value={form.business} onChange={event => update("business",event.target.value)} autoComplete="organization" />
        </label>
        <label className="min-w-0 text-sm font-medium">Country <span aria-hidden="true">*</span>
          <input className={field} required maxLength={80} value={form.country} onChange={event => update("country",event.target.value)} autoComplete="country-name" />
        </label>
      </div>
      <label className="min-w-0 text-sm font-medium">Website or social profile (optional)
        <input className={field} maxLength={150} value={form.website} onChange={event => update("website",event.target.value)} autoComplete="url" placeholder="Website or Instagram name" />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="min-w-0 text-sm font-medium">Number of works wanted <span aria-hidden="true">*</span>
          <input type="number" min="1" max="1000" className={field} required value={form.quantity} onChange={event => update("quantity",event.target.value)} inputMode="numeric" />
        </label>
        <fieldset className="min-w-0">
          <legend className="text-sm font-medium">Target budget per work (optional)</legend>
          <div className="flex gap-2">
            <input aria-label="Budget amount" type="number" min="0.01" step="0.01" max="1000000" inputMode="decimal" className={field+" flex-1"} value={form.budget} onChange={event => update("budget",event.target.value)} placeholder="Amount" />
            <select aria-label="Budget currency" className={field+" !w-auto shrink-0"} value={form.currency} onChange={event => update("currency",event.target.value)}><option>USD</option><option>EUR</option></select>
          </div>
        </fieldset>
      </div>
      <label className="min-w-0 text-sm font-medium">What are you looking for?
        <textarea className={field} rows={4} maxLength={500} value={form.interests} onChange={event => update("interests",event.target.value)} placeholder="Subject, size, technique, period, framed or unframed…" />
      </label>
      <label className="min-w-0 text-sm font-medium">Additional notes or proposed lot price (optional)
        <textarea className={field} rows={3} maxLength={500} value={form.notes} onChange={event => update("notes",event.target.value)} />
      </label>
      <button type="submit" disabled={blocked} className="min-h-12 w-full rounded bg-[#344d40] px-5 py-3 font-medium text-white hover:bg-[#263d30] disabled:opacity-50">Prepare enquiry</button>
      <p className="text-sm leading-6 text-neutral-600">Nothing is sent automatically. Poykee will confirm availability and trade terms personally.</p>
    </form>
    {draft && <section aria-live="polite" className="mt-5 min-w-0 rounded-lg border border-[#c6d2c7] bg-[#e6ebe4] p-4 sm:p-6">
      <h2 className="text-xl font-medium">Your enquiry is ready</h2>
      <p className="mt-2 text-sm text-neutral-600">Review your draft and open it in your email app, or copy it. No order or price is confirmed.</p>
      <textarea readOnly aria-label="Prepared trade enquiry" rows={10} className={field+" mt-4 text-sm"} value={draft.subject+"\n\n"+draft.body} />
      <div className="mt-4 flex flex-wrap gap-3">
        <a className="inline-flex min-h-12 items-center rounded bg-[#344d40] px-4 py-2 text-sm font-medium text-white" href={`mailto:poykeeart@gmail.com?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`}>Open email draft</a>
        <button type="button" onClick={copy} className="min-h-12 rounded border border-[#344d40] px-4 text-sm font-medium">{copied ? "Copied" : "Copy enquiry"}</button>
      </div>
      {canSave && <div className="mt-4 border-t border-[#c6d2c7] pt-4">
        <button type="button" disabled={saving || saved} onClick={saveRequest} className="min-h-12 rounded bg-[#344d40] px-4 text-sm font-medium text-white disabled:opacity-60">{saving ? "Saving…" : saved ? "Request saved" : "Submit to my trade account"}</button>
        {saveMessage && <p role="status" className="mt-3 text-sm">{saveMessage}</p>}
        {saved && <a href="/trade/account" className="mt-3 inline-flex min-h-11 items-center text-sm underline">View my requests</a>}
      </div>}
      {copyError && <p className="mt-3 text-sm">Please select and copy the text above.</p>}
    </section>}
  </div>;
}
