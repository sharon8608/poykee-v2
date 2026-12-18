"use client";

import { useEffect, useRef, useState } from "react";

type Status = { total: number; remaining: number };
type Failure = { listing_id: string; reason: string };
type Batch = Status & {
  enriched: number; failures: string[]; failure_details: Failure[]; paused: boolean;
};

async function request<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    ...(body === undefined ? {} : {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }),
    cache: "no-store"
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) {
    throw new Error(data?.error || `Request failed (${response.status}). You may resume.`);
  }
  return data as T;
}

export default function EtsyControls() {
  const [status, setStatus] = useState<Status | null>(null);
  const [running, setRunning] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [failures, setFailures] = useState<Failure[]>([]);
  const [message, setMessage] = useState("");
  const locked = useRef(false);
  const stop = useRef(false);
  const mounted = useRef(true);

  async function refresh() {
    const result = await request<Status>("/api/etsy/enrich");
    if (mounted.current) setStatus(result);
    return result;
  }

  useEffect(() => {
    mounted.current = true;
    void request<Status>("/api/etsy/enrich")
      .then(result => { if (mounted.current) setStatus(result); })
      .catch(error => { if (mounted.current) setMessage(error.message); });
    return () => { mounted.current = false; stop.current = true; };
  }, []);

  async function run() {
    if (locked.current) return;
    locked.current = true;
    stop.current = false;
    setRunning(true);
    setFailures([]);
    setMessage("Reading saved progress…");
    const skipped = new Map<string, Failure>();
    try {
      let progress = await refresh();
      while (mounted.current && !stop.current && progress.remaining > 0) {
        setMessage("Processing the next batch of listings…");
        const result = await request<Batch>("/api/etsy/enrich", { exclude: [...skipped.keys()] });
        if (!mounted.current) return;
        progress = result;
        setStatus(result);
        for (const id of result.failures) {
          skipped.set(id, result.failure_details.find(item => item.listing_id === id) ||
            { listing_id: id, reason: "Listing could not be enriched" });
        }
        setFailures([...skipped.values()]);
        if (result.paused) {
          setMessage("Paused: Etsy authorization or request limit requires attention. Resume later.");
          return;
        }
        if (result.remaining === 0) break;
        if (result.remaining <= skipped.size || (result.enriched === 0 && result.failures.length === 0)) {
          setMessage("All other listings processed. Retry the listings below separately.");
          return;
        }
        // Sequential requests avoid concurrent batches and allow Etsy a short pause.
        await new Promise(resolve => setTimeout(resolve, 750));
      }
      if (mounted.current) setMessage(progress.remaining === 0
        ? "All active listings enriched."
        : "Paused. Saved progress is kept.");
    } catch (error) {
      if (mounted.current) setMessage(error instanceof Error ? error.message : "Enrichment paused. Resume to continue.");
    } finally {
      locked.current = false;
      if (mounted.current) setRunning(false);
    }
  }

  async function synchronize() {
    if (locked.current) return;
    locked.current = true;
    setSyncing(true);
    setMessage("Synchronizing active listings…");
    try {
      const result = await request<{ imported: number }>("/api/etsy/sync", {});
      await refresh();
      if (mounted.current) setMessage(`Synchronized ${result.imported} listings.`);
    } catch (error) {
      if (mounted.current) setMessage(error instanceof Error ? error.message : "Synchronization failed");
    } finally {
      locked.current = false;
      if (mounted.current) setSyncing(false);
    }
  }

  const done = status ? Math.max(0, status.total - status.remaining) : 0;
  return (
    <div className="mt-6 border-t pt-5">
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={running || syncing} onClick={synchronize}
          className="rounded border border-neutral-400 px-4 py-2 disabled:opacity-50">
          {syncing ? "Synchronizing…" : "Synchronize Etsy listings"}
        </button>
        <button type="button" disabled={running || syncing} onClick={run}
          className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50">
          {running ? "Enriching…" : failures.length ? "Retry / resume enrichment" : "Enrich all Etsy listings"}
        </button>
        {running && (
          <button type="button" onClick={() => { stop.current = true; setMessage("Pausing after the current batch…"); }}
            className="rounded border px-4 py-2">Pause</button>
        )}
      </div>
      <div className="mt-5" aria-live="polite">
        {status && (
          <>
            <p className="text-sm font-medium">{done} / {status.total} enriched · {status.remaining} remaining</p>
            <progress className="mt-2 h-3 w-full accent-blue-700" value={done} max={Math.max(1, status.total)} aria-label="Etsy enrichment progress" />
          </>
        )}
        {message && <p className="mt-3 text-sm text-neutral-700" role="status">{message}</p>}
        <p className="mt-2 text-xs text-neutral-500">Keep this page open while running. You can pause or return later without losing saved progress.</p>
      </div>
      {failures.length > 0 && (
        <details className="mt-4 rounded border border-amber-300 bg-amber-50 p-3 text-sm">
          <summary className="cursor-pointer font-medium">{failures.length} listings need a retry</summary>
          <ul className="mt-2 space-y-1">
            {failures.map(failure => <li key={failure.listing_id}>{failure.listing_id} — {failure.reason}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}
