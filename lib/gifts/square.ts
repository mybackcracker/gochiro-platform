import "next/dist/compiled/server-only";
import type { GiftRecord } from "./model";
import { regionLabel } from "./catalog";

export type SquarePayment = {
  id: string; order_id?: string; location_id?: string; status: string;
  amount_money?: { amount: number; currency: string }; refunded_money?: { amount: number; currency: string };
  created_at?: string;
};
export function squareConfig() {
  const environment = process.env.SQUARE_ENVIRONMENT;
  const token = process.env.SQUARE_ACCESS_TOKEN, location = process.env.SQUARE_LOCATION_ID;
  if (!token || !location || (environment !== "production" && environment !== "sandbox")) throw new Error("Square is not configured.");
  if (process.env.VERCEL_ENV === "preview" && environment !== "sandbox") throw new Error("Preview checkout requires Square sandbox.");
  return { environment, token, location, base: environment === "production" ? "https://connect.squareup.com" : "https://connect.squareupsandbox.com" };
}
export async function squareRequest(path: string, body?: object) {
  const config = squareConfig();
  const response = await fetch(config.base + path, { method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json", "Square-Version": "2026-09-16" },
    body: body ? JSON.stringify(body) : undefined, cache: "no-store", signal: AbortSignal.timeout(15000) });
  const data = await response.json();
  if (!response.ok || data.errors?.length) throw new Error("Square request failed.");
  return data;
}
export async function createGiftLink(record: GiftRecord) {
  const { location } = squareConfig();
  const base = process.env.GIFTS_SITE_URL;
  if (!base || new URL(base).protocol !== "https:") throw new Error("Gift website URL is not configured.");
  const data = await squareRequest("/v2/online-checkout/payment-links", {
    idempotency_key: `gift-${record.id}`,
    description: `Gift certificate purchase ${record.id}`,
    order: { location_id: location, reference_id: record.id, line_items: [{
      name: `Go Chiro Mobile Gift Certificate — ${regionLabel(record.quote.region)} — ${record.quote.visitLabel} — Weekday only`,
      quantity: "1", base_price_money: { amount: record.quote.amountCents, currency: "USD" },
    }] },
    checkout_options: { allow_tipping: false, enable_coupon: false, enable_loyalty: false,
      redirect_url: `${new URL(base).origin}/gift/thanks` },
    pre_populated_data: { buyer_email: record.purchaserEmail },
    payment_note: `Gift certificate ${record.id}; weekday only; ${record.quote.region}; ${record.quote.visit}`,
  });
  const link = data.payment_link;
  if (!link?.id || !link?.order_id || !link?.url) throw new Error("Square did not return a complete gift checkout.");
  const url = new URL(link.url);
  if (url.protocol !== "https:" || !["square.link", "sandbox.square.link"].includes(url.hostname)) throw new Error("Unexpected Square checkout URL.");
  return { paymentLinkId: link.id as string, orderId: link.order_id as string, checkoutUrl: link.url as string };
}
export async function getSquarePayment(id: string): Promise<SquarePayment> {
  const data = await squareRequest(`/v2/payments/${encodeURIComponent(id)}`);
  if (!data.payment?.id) throw new Error("Square payment not found.");
  return data.payment;
}
export function paymentMatches(record: GiftRecord, payment: SquarePayment, location: string) {
  return payment.order_id === record.orderId && payment.location_id === location &&
    payment.amount_money?.currency === "USD" && payment.amount_money.amount === record.quote.amountCents;
}
export async function giftLinkInventory() {
  const links = [];
  const config = squareConfig();
  const location = (await squareRequest(`/v2/locations/${encodeURIComponent(config.location)}`)).location;
  if (!location || location.id !== config.location || location.status !== "ACTIVE") throw new Error("Square merchant location is not active.");
  let cursor: string | undefined;
  do {
    const data = await squareRequest(`/v2/online-checkout/payment-links?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
    for (const link of data.payment_links || []) {
      const order = link.order_id ? (await squareRequest(`/v2/orders/${encodeURIComponent(link.order_id)}`)).order : null;
      if (!/gift/i.test(JSON.stringify([link.description, link.payment_note, order?.line_items?.map((item: { name: string }) => item.name)]))) continue;
      links.push({ id: link.id, url: link.url, orderId: link.order_id, locationId: order?.location_id,
        items: order?.line_items?.map((item: { name: string; base_price_money: unknown; quantity: string }) => ({ name: item.name, price: item.base_price_money, quantity: item.quantity })),
        environment: squareConfig().environment });
    }
    cursor = data.cursor;
  } while (cursor);
  return { location: { id: location.id, name: location.name, status: location.status }, environment: config.environment, links };
}
