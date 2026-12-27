import { getActor, tradeWritesEnabled } from "@/lib/auth/server";
import { validateRequest } from "@/lib/concierge/request-model";
import { saveTradeRequest } from "@/lib/concierge/request-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const reply = (data: object, status: number) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  // Default-off, no deployment or external mail side effects.
  if (!tradeWritesEnabled()) return reply({ error: "Online requests are not enabled." }, 503);
  const expected = process.env.POYKEE_TRADE_ORIGIN || new URL(request.url).origin;
  if (request.headers.get("origin") !== expected) return reply({ error: "Invalid request origin." }, 403);
  const actor = await getActor();
  if (actor?.role !== "trade") return reply({ error: "Approved trade account required." }, 403);
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) return reply({ error: "JSON required." }, 415);
  if (Number(request.headers.get("content-length")) > 20000) return reply({ error: "Request too large." }, 413);
  let parsed: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 20000) return reply({ error: "Request too large." }, 413);
    parsed = JSON.parse(raw);
  } catch { return reply({ error: "Invalid request." }, 400); }
  const input = validateRequest(parsed);
  if (!input) return reply({ error: "Please check the request details." }, 400);
  const result = await saveTradeRequest(input);
  return result.ok ? reply({ id: result.id, status: "received" }, result.duplicate ? 200 : 201)
    : reply({ error: result.message }, result.status);
}
