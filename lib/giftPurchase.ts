import "next/dist/compiled/server-only";
import { giftLedgerConfigured } from "./giftLedger";
import { giftQuote } from "./giftCertificates";
import { resolveGiftRedeemUrl, validSquareId, isVerifiedGiftPayment, type GiftSession, type SquareGiftPayment } from "./giftPurchaseCore";

export const GIFT_SESSION_COOKIE = "__Host-gcm-gift";
const SESSION_MAX_AGE = 7 * 24 * 60 * 60;
export const giftSessionMaxAge = SESSION_MAX_AGE;
export function giftPurchaseConfigured(): boolean {
  const origin = process.env.GOCHIRO_GIFT_RETURN_ORIGIN || "";
  const environment = process.env.SQUARE_ENVIRONMENT;
  let validOrigin = false;
  try {
    const u = new URL(origin);
    validOrigin = u.protocol === "https:" && u.origin === origin && !u.username && !u.password &&
      (environment === "production" ? ["www.gochiromobile.com", "gochiromobile.com"].includes(u.hostname) : (u.hostname.endsWith(".vercel.app") || ["www.gochiromobile.com", "gochiromobile.com"].includes(u.hostname))) && !u.port;
  } catch {}
  return giftLedgerConfigured() && process.env.GOCHIRO_GIFT_PURCHASE_ENABLED === "true" && validOrigin &&
    (environment === "production" || (environment === "sandbox" && process.env.VERCEL_ENV !== "production" && !!process.env.GOCHIRO_GIFT_TEST_EMAIL)) &&
    !!process.env.SQUARE_ACCESS_TOKEN && !!process.env.SQUARE_LOCATION_ID &&
    /^[a-f0-9]{64}$/.test(process.env.GOCHIRO_GIFT_PURCHASE_SECRET || "");
}
export function giftPurchaseSecret(): string {
  if (!giftPurchaseConfigured()) throw Error("Gift purchases unavailable");
  return process.env.GOCHIRO_GIFT_PURCHASE_SECRET!;
}
export function giftOriginMatches(origin: string | null): boolean {
  return giftPurchaseConfigured() && origin === process.env.GOCHIRO_GIFT_RETURN_ORIGIN;
}
export function giftRedeemUrl(): string {
  return resolveGiftRedeemUrl(squareEnvironment(), process.env.GOCHIRO_GIFT_RETURN_ORIGIN || "");
}
function squareEnvironment(): GiftSession["environment"] {
  if (!giftPurchaseConfigured()) throw Error("Gift purchases unavailable");
  return process.env.SQUARE_ENVIRONMENT as GiftSession["environment"];
}
async function square<T>(path: string, body?: object): Promise<T> {
  const base = squareEnvironment() === "production" ? "https://connect.squareup.com" : "https://connect.squareupsandbox.com";
  const response = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: "Bearer " + process.env.SQUARE_ACCESS_TOKEN, "Square-Version": "2026-09-16", "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: "no-store", signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw Error("Square temporarily unavailable");
  return await response.json() as T;
}
export async function startGiftCheckout(zip: string): Promise<{ session: GiftSession; url: string }> {
  const quote = giftQuote(zip);
  if (!quote || ![100, 160].includes(quote.price)) throw Error("No gift price");
  const environment = squareEnvironment();
  const amount = quote.price * 100;
  const data = await square<{ payment_link?: { url?: string; order_id?: string } }>("/v2/online-checkout/payment-links", {
    idempotency_key: crypto.randomUUID(),
    quick_pay: {
      name: "Go Chiro Mobile Gift Certificate — New Patient (" + (quote.tier === "standard" ? "Standard" : "Premium") + " Area, Weekday)",
      price_money: { amount, currency: "USD" }, location_id: process.env.SQUARE_LOCATION_ID,
    },
    payment_note: "Gift certificate · weekday new-patient home visit · service ZIP " + quote.zip,
    checkout_options: {
      allow_tipping: false, ask_for_shipping_address: false,
      redirect_url: process.env.GOCHIRO_GIFT_RETURN_ORIGIN + "/gift-certificates/complete",
    },
  });
  const link = data.payment_link;
  if (!link?.url || !validSquareId(link.order_id)) throw Error("Invalid checkout response");
  const target = new URL(link.url);
  const hosts = environment === "production" ? ["square.link", "checkout.square.site"] : ["square.link", "checkout.square.site", "sandbox.square.link", "checkout.squareupsandbox.com"];
  if (target.protocol !== "https:" || !hosts.includes(target.hostname) || target.username || target.password || target.port) throw Error("Invalid checkout destination");
  return { session: { orderId: link.order_id, zip: quote.zip, amount, environment, expires: Date.now() + SESSION_MAX_AGE * 1000 }, url: target.href };
}
export async function confirmGiftPayment(session: GiftSession): Promise<SquareGiftPayment | null> {
  if (session.environment !== squareEnvironment()) return null;
  const locationId = process.env.SQUARE_LOCATION_ID!;
  const response = await square<{ order?: { id?: string; location_id?: string; tenders?: { payment_id?: string }[] } }>("/v2/orders/" + encodeURIComponent(session.orderId));
  const order = response.order;
  if (!order || order.id !== session.orderId || order.location_id !== locationId || order.tenders?.length !== 1) return null;
  const id = order.tenders[0].payment_id;
  if (!validSquareId(id)) return null;
  const result = await square<{payment?: SquareGiftPayment}>("/v2/payments/" + encodeURIComponent(id));
  return result.payment && result.payment.id === id && isVerifiedGiftPayment(result.payment, session, locationId) ? result.payment : null;
}
