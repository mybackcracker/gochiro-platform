import "next/dist/compiled/server-only";
import { createHash, randomBytes } from "node:crypto";
import { giftQuote, GIFT_TERMS } from "./catalog";
import { mutateGift, type GiftRecord, type GiftStore } from "./model";
import { createGiftLink, getSquarePayment, paymentMatches, squareConfig } from "./square";
import { certificateToken, secret, signature } from "./security";

export function parsePurchase(input: unknown) {
  if (!input || typeof input !== "object") throw new Error("Check the gift details.");
  const b = input as Record<string, unknown>;
  const fields = ["attempt", "zip", "visit", "purchaserName", "purchaserEmail", "recipientName"];
  for (const field of fields) if (typeof b[field] !== "string") throw new Error("Check the gift details.");
  const attempt = b.attempt as string, zip = (b.zip as string).trim(), visit = b.visit as string;
  const purchaserName = (b.purchaserName as string).trim(), purchaserEmail = (b.purchaserEmail as string).trim();
  const recipientName = (b.recipientName as string).trim();
  if (!/^[0-9a-f-]{36}$/i.test(attempt) || !purchaserName || purchaserName.length > 100 || recipientName.length > 100 ||
      purchaserEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(purchaserEmail) ||
      /[\r\n\x00-\x1f\x7f]/.test(purchaserName + purchaserEmail + recipientName) || b.acceptTerms !== true ||
      (visit === "care-plan" && b.carePlanEligible !== true)) throw new Error("Check the gift details and eligibility.");
  const quote = giftQuote(zip, visit);
  if (!quote) throw new Error("This location or visit requires an individual quote.");
  return { attempt, quote, purchaserName, purchaserEmail, recipientName };
}
export async function startGiftCheckout(store: GiftStore, input: unknown) {
  const purchase = parsePurchase(input);
  const id = signature(secret("GIFTS_CERTIFICATE_SECRET"), `purchase:${purchase.attempt}`).slice(0, 40);
  const fingerprint = createHash("sha256").update(JSON.stringify(purchase)).digest("hex");
  let record = await store.get("id", id);
  if (!record) {
    const proposed: GiftRecord = { id, version: 1, fingerprint, createdAt: new Date().toISOString(),
      quote: purchase.quote, purchaserName: purchase.purchaserName, purchaserEmail: purchase.purchaserEmail, recipientName: purchase.recipientName,
      certificateNumber: `GCM-${randomBytes(10).toString("hex").toUpperCase()}`, paymentStatus: "PENDING", refundedCents: 0,
      remainingCents: 0, delivery: "pending", redemptionStatus: "unused", refundHold: false, cancelled: false, events: [], terms: [...GIFT_TERMS] };
    await store.save(proposed, 0);
    record = await store.get("id", id);
  }
  if (!record || record.fingerprint !== fingerprint || record.cancelled || record.paymentStatus !== "PENDING") throw new Error("Start a new gift purchase.");
  if (record.checkoutUrl) return record;
  // The exact same request and Square idempotency key are reused after network failures.
  const link = await createGiftLink(record);
  return mutateGift(store, id, current => ({ ...current, ...link }));
}

export async function reconcileGiftPayment(store: GiftStore, paymentId: string) {
  const payment = await getSquarePayment(paymentId);
  if (!payment.order_id) return null;
  const found = await store.get("orderId", payment.order_id);
  if (!found) return null; // Ignore all ordinary appointment payments.
  return mutateGift(store, found.id, r => {
    if (!paymentMatches(r, payment, squareConfig().location) || (r.paymentId && r.paymentId !== payment.id)) {
      return { ...r, paymentStatus: "REVIEW", refundHold: true };
    }
    if (payment.status !== "COMPLETED") return r;
    const refunded = payment.refunded_money?.amount || 0;
    if (refunded < r.refundedCents) return r;
    const refundDifference = refunded - r.refundedCents;
    const alreadyPaid = !!r.paymentId;
    r.paymentId = payment.id;
    r.paidAt ||= payment.created_at || new Date().toISOString();
    if (!alreadyPaid) r.remainingCents = r.quote.amountCents;
    r.remainingCents = Math.max(0, r.remainingCents - refundDifference);
    r.refundedCents = refunded;
    // A partial refund, unexpected amount, or refund after use requires owner review.
    if (refunded) { r.paymentStatus = refunded === r.quote.amountCents ? "REFUNDED" : "REVIEW"; r.refundHold = true; }
    else if (r.paymentStatus !== "REVIEW") r.paymentStatus = "COMPLETED";
    return r;
  });
}

export async function deliverGift(store: GiftStore, id: string, send: (r: GiftRecord, url: string) => Promise<void>) {
  let claimed = false;
  const r = await mutateGift(store, id, current => {
    claimed = false;
    if (current.paymentStatus !== "COMPLETED" || current.cancelled || current.refundHold || current.delivery !== "pending") return current;
    claimed = true;
    return { ...current, delivery: "sending", deliveryStartedAt: new Date().toISOString() };
  });
  if (!claimed) return;
  const base = process.env.GIFTS_SITE_URL;
  if (!base) throw new Error("Gift site URL is not configured.");
  const url = `${new URL(base).origin}/api/gifts/certificate?id=${encodeURIComponent(id)}&token=${encodeURIComponent(certificateToken(id))}`;
  try {
    await send(r, url);
    await mutateGift(store, id, current => ({ ...current, delivery: "sent", deliveredAt: new Date().toISOString() }));
  } catch {
    await mutateGift(store, id, current => ({ ...current, delivery: "review" }));
    // Ambiguous Gmail outcomes are never automatically resent, avoiding duplicate delivery.
    throw new Error("Certificate delivery needs review.");
  }
}
