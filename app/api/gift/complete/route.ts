import { NextRequest, NextResponse } from "next/server";
import { claimGiftDelivery, markGiftSent } from "@/lib/giftLedger";
import { giftRedeemUrl, giftOriginMatches, giftPurchaseConfigured, giftPurchaseSecret, GIFT_SESSION_COOKIE, confirmGiftPayment } from "@/lib/giftPurchase";
import { decodeGiftSession, giftCodeForPayment, normalizeGiftDelivery, renderGiftEmail, validSquareId } from "@/lib/giftPurchaseCore";
import { sendEmail } from "@/lib/gmail";
import { BUSINESS_NAME, PUBLIC_CONTACT_EMAIL } from "@/lib/gochiro";

export const runtime = "nodejs";
export const maxDuration = 60;
const reply = (body: object, status = 200) => NextResponse.json(body, {status, headers: {"Cache-Control": "no-store"}});
function getSession(req: NextRequest, orderId: unknown) {
  const sessions = req.cookies.getAll().filter(c => c.name.startsWith(GIFT_SESSION_COOKIE + "-"));
  const cookie = validSquareId(orderId) ? sessions.find(c => c.name === GIFT_SESSION_COOKIE + "-" + orderId) : sessions.length === 1 ? sessions[0] : undefined;
  if (!cookie) return null;
  const session = decodeGiftSession(cookie.value, giftPurchaseSecret());
  return session && cookie.name === GIFT_SESSION_COOKIE + "-" + session.orderId && (!orderId || orderId === session.orderId) ? session : null;
}
const missing = "We could not find this checkout in your browser. If you paid, please keep your Square receipt and contact Go Chiro Mobile.";
const unpaid = "Square has not confirmed this payment yet. Please retry shortly. Do not pay again if you already have your receipt.";
const deliveryPending = "Your payment was verified. Certificate delivery is pending. Please check your email before contacting us.";
export async function GET(req: NextRequest) {
  if (!giftPurchaseConfigured()) return reply({error: "Gift purchases are not available yet."}, 503);
  try {
    const orderId = req.nextUrl.searchParams.get("order_id") || req.nextUrl.searchParams.get("orderId");
    const session = getSession(req, orderId);
    if (!session) return reply({error: missing}, 400);
    if (!(await confirmGiftPayment(session))) return reply({error: unpaid}, 409);
    return reply({verified: true, zip: session.zip, amount: session.amount / 100});
  } catch {
    return reply({error: "Unable to check your payment right now. Please retry shortly."}, 503);
  }
}
export async function POST(req: NextRequest) {
  if (!giftPurchaseConfigured()) return reply({error: "Gift purchases are not available yet."}, 503);
  if (!giftOriginMatches(req.headers.get("origin"))) return reply({error: "Invalid request."}, 403);
  try {
    const body = await req.json();
    const session = getSession(req, body?.orderId);
    if (!session) return reply({error: missing}, 400);
    const delivery = normalizeGiftDelivery(body);
    if (!delivery) return reply({error: "Please enter the recipient’s name and a valid email address."}, 400);
    const payment = await confirmGiftPayment(session);
    if (!payment || !payment.id) return reply({error: unpaid}, 409);
    const to = session.environment === "sandbox" ? process.env.GOCHIRO_GIFT_TEST_EMAIL : delivery.email;
    if (!to || !normalizeGiftDelivery({...delivery, email: to})) throw Error("Delivery not configured");
    let code = "";
    let state: Awaited<ReturnType<typeof claimGiftDelivery>> = "collision";
    for (let attempt = 0; attempt < 25; attempt++) {
      code = giftCodeForPayment(payment.id, giftPurchaseSecret(), attempt);
      state = await claimGiftDelivery(payment.id, code, session.zip);
      if (state !== "collision") break;
    }
    if (state === "collision") throw Error("Certificate allocation exhausted");
    if (state === "pending") return reply({error: deliveryPending}, 409);
    if (state === "send") {
      // Both sandbox and production require a fully paid Square order. For
      // sandbox, route emails only to the practice's configured test inbox.
      await sendEmail({to, fromName: BUSINESS_NAME, fromAddress: PUBLIC_CONTACT_EMAIL, ...renderGiftEmail(delivery, session.zip, code, giftRedeemUrl())});
      await markGiftSent(payment.id);
    }
    const res = reply({sent: true});
    res.cookies.set(GIFT_SESSION_COOKIE + "-" + session.orderId, "", {secure: true, httpOnly: true, sameSite: "lax", path: "/", maxAge: 0});
    return res;
  } catch {
    return reply({error: "Unable to complete delivery right now. Please retry shortly; you will not be charged again."}, 503);
  }
}
