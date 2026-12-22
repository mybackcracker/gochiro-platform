import { NextRequest, NextResponse } from "next/server";
import { giftQuote } from "@/lib/giftCertificates";
import { giftOriginMatches, giftPurchaseConfigured, giftPurchaseSecret, GIFT_SESSION_COOKIE, giftSessionMaxAge, startGiftCheckout } from "@/lib/giftPurchase";
import { encodeGiftSession } from "@/lib/giftPurchaseCore";

export const runtime = "nodejs";
const reply = (body: object, status = 200) => NextResponse.json(body, {status, headers: {"Cache-Control": "no-store"}});
export async function POST(req: NextRequest) {
  if (!giftPurchaseConfigured()) return reply({error: "Gift purchases are not available yet."}, 503);
  if (!giftOriginMatches(req.headers.get("origin"))) return reply({error: "Invalid request."}, 403);
  try {
    const body = await req.json();
    if (typeof body?.zip !== "string" || !giftQuote(body.zip)) return reply({error: "Enter a valid service ZIP."}, 400);
    // Keep the number of outstanding sessions bounded on the buyer's device.
    if (req.cookies.getAll().filter(c => c.name.startsWith(GIFT_SESSION_COOKIE + "-")).length >= 5) {
      return reply({error: "You have several open gift checkouts. Finish an existing purchase before starting another."}, 409);
    }
    const { session, url } = await startGiftCheckout(body.zip);
    const res = reply({url});
    res.cookies.set(GIFT_SESSION_COOKIE + "-" + session.orderId, encodeGiftSession(session, giftPurchaseSecret()), {
      secure: true, httpOnly: true, sameSite: "lax", path: "/", maxAge: giftSessionMaxAge,
    });
    return res;
  } catch {
    return reply({error: "Unable to open Square checkout. Please try again."}, 503);
  }
}
