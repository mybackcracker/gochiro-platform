import { giftStore } from "@/lib/gifts/registry";
import { startGiftCheckout, parsePurchase } from "@/lib/gifts/service";
import { checkoutReady, PRIVATE_HEADERS } from "@/lib/gifts/security";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site" || !request.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json({ error: "Start your purchase from the gift page." }, { status: 403, headers: PRIVATE_HEADERS });
  }
  if (!checkoutReady()) return Response.json({ error: "Online gift purchases are not open yet. Call or text 610-494-0412." }, { status: 503, headers: PRIVATE_HEADERS });
  const raw = await request.text();
  if (raw.length > 4096) return Response.json({ error: "Request too large." }, { status: 413, headers: PRIVATE_HEADERS });
  let input: unknown;
  try { input = JSON.parse(raw); parsePurchase(input); }
  catch { return Response.json({ error: "Please check the gift details, eligibility, and terms." }, { status: 400, headers: PRIVATE_HEADERS }); }
  try {
    const result = await startGiftCheckout(giftStore, input);
    return Response.json({ url: result.checkoutUrl }, { headers: PRIVATE_HEADERS });
  } catch {
    return Response.json({ error: "Checkout could not be opened. Retry using the same details or contact us." }, { status: 502, headers: PRIVATE_HEADERS });
  }
}
