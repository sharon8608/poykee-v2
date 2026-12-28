"use client";
import { useT } from "@/components/LocaleProvider";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { MAX_SELECTION, selectionIds } from "@/lib/concierge/trade";

const KEY = "poykee-selection-v1";
const EVENT = "poykee-selection-change";
let memory = "[]";
function snapshot() {
  try { return window.localStorage.getItem(KEY) ?? memory; } catch { return memory; }
}
function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => { window.removeEventListener(EVENT, callback); window.removeEventListener("storage", callback); };
}
function useSelection() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => "[]");
  try { return selectionIds(JSON.parse(raw)); } catch { return []; }
}
function update(ids: string[]) {
  const value = JSON.stringify(selectionIds(ids));
  memory = value;
  try { window.localStorage.setItem(KEY, value); } catch { /* Selection remains in memory. */ }
  window.dispatchEvent(new Event(EVENT));
}
function selectionHref(ids: string[], request = "") {
  const params = new URLSearchParams();
  for (const id of ids) params.append("item", id);
  if (request) params.set("request", request.slice(0, 500));
  return "/trade" + (params.size ? "?" + params.toString() : "");
}
export function SelectArtwork({ id }: { id: string }) {
  const t=useT();
  const ids = useSelection();
  const selected = ids.includes(id);
  const valid = selectionIds([id]).length === 1;
  const full = !selected && ids.length >= MAX_SELECTION;
  if (!valid) return null;
  return <button type="button" aria-pressed={selected} disabled={full}
    onClick={() => update(selected ? ids.filter(item => item !== id) : [...ids, id])}
    className={`min-h-11 w-full rounded border px-3 py-2.5 text-center text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${selected ? "border-[#171717] bg-[#f3f3f3]" : "border-neutral-300 bg-white hover:border-[#171717]"}`}>
    {selected ? t("✓ Added to selection") : full ? t("Selection full (12)") : t("+ Add to selection")}
  </button>;
}
export function TradeSelectionLink({ className = "", label = "Trade & selection", request = "", onClick }: { className?: string; label?: string; request?: string; onClick?: () => void }) {
  const ids = useSelection();
  return <Link prefetch={false} href={selectionHref(ids, request)} onClick={onClick} className={className}>
    {label}{ids.length > 0 ? ` (${ids.length})` : ""}
  </Link>;
}
export function RestoreSelection({ request = "", current }: { request?: string; current: string[] }) {
  const t=useT();
  const ids = useSelection();
  const different = ids.length > 0 && ids.join(",") !== current.join(",");
  return different ? <Link href={selectionHref(ids, request)} className="inline-flex min-h-11 items-center rounded border border-[#171717] px-4 text-sm font-medium">{t("Review my selection")} ({ids.length})</Link> : null;
}
export function RemoveArtwork({ id, current, request = "" }: { id: string; current: string[]; request?: string }) {
  const t=useT();
  const ids = useSelection();
  return <Link href={selectionHref(current.filter(item => item !== id), request)} onClick={() => update(ids.filter(item => item !== id))} className="inline-flex min-h-11 items-center text-sm underline">{t("Remove")}</Link>;
}
