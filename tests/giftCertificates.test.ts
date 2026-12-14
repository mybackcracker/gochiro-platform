import assert from "node:assert/strict";
import test from "node:test";
import { createHmac } from "node:crypto";
import { giftCatalog, giftQuote } from "../lib/gifts/catalog";
import { ZIPS, priceFor, PAYMENT_LINKS } from "../lib/gochiro";
import { mutateGift, redeemRecord, type GiftRecord, type GiftStore } from "../lib/gifts/model";
import { parsePurchase, startGiftCheckout, reconcileGiftPayment, deliverGift } from "../lib/gifts/service";
import { checkoutReady, validSquareSignature } from "../lib/gifts/security";
import { certificateHtml } from "../lib/gifts/certificate";

class MemoryStore implements GiftStore {
  records = new Map<string, GiftRecord>();
  async get(field: "id" | "orderId" | "certificateNumber", value: string) {
    const record = [...this.records.values()].find(r => r[field] === value);
    return record ? structuredClone(record) : null;
  }
  async save(record: GiftRecord, expectedVersion: number) {
    if ((this.records.get(record.id)?.version || 0) !== expectedVersion) return false;
    this.records.set(record.id, structuredClone(record)); return true;
  }
}
const purchase = { attempt: "00000000-0000-4000-8000-000000000001", zip: "19014", visit: "new-patient", purchaserName: "Example Buyer", purchaserEmail: "buyer@example.test", recipientName: "Example Recipient", acceptTerms: true };
function record(): GiftRecord {
  return { id: "a".repeat(40), version: 1, fingerprint: "test", createdAt: "2026-12-14T12:00:00Z", quote: giftQuote("19014", "new-patient")!, purchaserName: "Example", purchaserEmail: "buyer@example.test", recipientName: "Recipient", certificateNumber: "GCM-" + "A".repeat(20), paymentStatus: "PENDING", refundedCents: 0, remainingCents: 0, orderId: "gift-order", delivery: "pending", redemptionStatus: "unused", refundHold: false, cancelled: false, events: [] };
}
function configure(t: { after: (fn: () => void) => void }) {
  const previous = process.env;
  process.env = { ...previous, VERCEL_ENV: "preview", SQUARE_ENVIRONMENT: "sandbox", SQUARE_ACCESS_TOKEN: "synthetic-token", SQUARE_LOCATION_ID: "synthetic-location", GIFTS_CERTIFICATE_SECRET: "x".repeat(40), GIFTS_SITE_URL: "https://example.test" };
  t.after(() => { process.env = previous; });
}

test("all 25 gift products use authoritative regions and weekday prices, excluding group/accident visits", () => {
  const catalog = giftCatalog(); assert.equal(catalog.length, 25);
  for (const item of catalog) {
    assert.deepEqual(item.zips, ZIPS[item.region]);
    assert.equal(item.amountCents, priceFor(item.region, item.visit)! * 100);
    assert.equal(item.coverage, "Weekday only"); assert.equal(item.paymentLinkId, null);
  }
  assert.equal(giftQuote("99999", "new-patient"), null);
  assert.equal(giftQuote("19014", "group-visit"), null);
  assert.equal(giftQuote("19014", "priority-accident"), null);
  assert.equal(giftQuote("19014", "constructor"), null);
});
test("purchase validation rejects invalid email, header injection, missing terms, and unconfirmed care-plan eligibility", () => {
  for (const extra of [{ purchaserEmail: "not-email" }, { purchaserName: "Name\r\nBcc: victim@example.test" }, { acceptTerms: false }, { visit: "care-plan" }, { zip: "00000" }]) assert.throws(() => parsePurchase({ ...purchase, ...extra }));
  assert.equal(parsePurchase({ ...purchase, visit: "care-plan", carePlanEligible: true }).quote.amountCents, 8000);
});
test("checkout is closed by default and never uses production Square credentials in preview", t => {
  configure(t); assert.equal(checkoutReady(), false);
  Object.assign(process.env, { GIFTS_CHECKOUT_ENABLED: "true", GIFTS_POLICY_APPROVED: "true", GIFTS_MERCHANT_REVIEWED: "true", GIFTS_REGISTRY_URL: "configured", GIFTS_REGISTRY_SECRET: "configured", GIFTS_SQUARE_WEBHOOK_SIGNATURE_KEY: "configured", GIFTS_SQUARE_WEBHOOK_URL: "configured" });
  assert.equal(checkoutReady(), true); process.env.SQUARE_ENVIRONMENT = "production"; assert.equal(checkoutReady(), false);
});
test("dedicated checkout is idempotent, fixed-price, and never reuses ordinary links", async t => {
  configure(t); const store = new MemoryStore(); let calls = 0;
  const originalLinks = JSON.stringify(PAYMENT_LINKS);
  t.mock.method(globalThis, "fetch", async (_url: unknown, init: RequestInit) => {
    calls++; const body = JSON.parse(String(init.body));
    assert.equal(body.order.location_id, "synthetic-location");
    assert.equal(body.order.line_items[0].base_price_money.amount, 10000);
    assert.match(body.order.line_items[0].name, /Gift Certificate — West/);
    assert.ok(body.order.reference_id.length <= 40);
    assert.equal(body.checkout_options.allow_tipping, false);
    return Response.json({ payment_link: { id: "gift-link", order_id: "gift-order", url: "https://sandbox.square.link/u/gift-test" } });
  });
  const a = await startGiftCheckout(store, purchase), b = await startGiftCheckout(store, purchase);
  assert.equal(a.id, b.id); assert.equal(a.certificateNumber, b.certificateNumber); assert.equal(calls, 1);
  assert.equal(a.paymentStatus, "PENDING"); assert.equal(a.remainingCents, 0);
  assert.equal(JSON.stringify(PAYMENT_LINKS), originalLinks);
  await assert.rejects(() => startGiftCheckout(store, { ...purchase, recipientName: "Changed" }));
});
test("webhook verification binds signature to exact URL and raw body", t => {
  configure(t); process.env.GIFTS_SQUARE_WEBHOOK_URL = "https://example.test/api/gifts/webhook"; process.env.GIFTS_SQUARE_WEBHOOK_SIGNATURE_KEY = "webhook-test-secret";
  const raw = '{"type":"payment.updated"}';
  const signature = createHmac("sha256", "webhook-test-secret").update(process.env.GIFTS_SQUARE_WEBHOOK_URL + raw).digest("base64");
  assert.equal(validSquareSignature(raw, signature), true); assert.equal(validSquareSignature(raw + " ", signature), false); assert.equal(validSquareSignature(raw, "forged"), false);
});
test("only completed matching payments activate a gift; ordinary payments are ignored", async t => {
  configure(t); const store = new MemoryStore(); await store.save(record(), 0);
  let status = "PENDING", order = "gift-order", amount = 10000;
  t.mock.method(globalThis, "fetch", async () => Response.json({ payment: { id: "payment-1", order_id: order, location_id: "synthetic-location", status, amount_money: { amount, currency: "USD" } } }));
  assert.equal((await reconcileGiftPayment(store, "payment-1"))!.paymentStatus, "PENDING");
  status = "COMPLETED"; const paid = (await reconcileGiftPayment(store, "payment-1"))!;
  assert.equal(paid.remainingCents, 10000);
  const replay = (await reconcileGiftPayment(store, "payment-1"))!; assert.equal(replay.remainingCents, 10000);
  order = "ordinary-order"; assert.equal(await reconcileGiftPayment(store, "payment-1"), null);
  order = "gift-order"; amount = 6000;
  assert.equal((await reconcileGiftPayment(store, "payment-1"))!.paymentStatus, "REVIEW");
});
test("concurrent webhook delivery claims issue one certificate and send once", async t => {
  configure(t); const store = new MemoryStore(); const r = record(); r.paymentStatus = "COMPLETED"; r.remainingCents = 10000; await store.save(r, 0);
  let sent = 0;
  const send = async (r: GiftRecord, url: string) => { sent++; assert.match(url, /token=/); assert.equal(r.certificateNumber, record().certificateNumber); };
  await Promise.all([deliverGift(store, r.id, send), deliverGift(store, r.id, send)]);
  assert.equal(sent, 1); assert.equal((await store.get("id", r.id))!.delivery, "sent");
  await deliverGift(store, r.id, send); assert.equal(sent, 1);
});
test("pending payments never deliver and ambiguous email failures require manual review", async t => {
  configure(t); const store = new MemoryStore(); const r = record(); await store.save(r, 0); let calls = 0;
  const fail = async () => { calls++; throw new Error("Unknown email outcome"); };
  await deliverGift(store, r.id, fail); assert.equal(calls, 0);
  await mutateGift(store, r.id, r => ({ ...r, paymentStatus: "COMPLETED", remainingCents: 10000 }));
  await assert.rejects(() => deliverGift(store, r.id, fail)); await deliverGift(store, r.id, fail);
  assert.equal(calls, 1); assert.equal((await store.get("id", r.id))!.delivery, "review");
});
test("partial redemption preserves value and concurrent duplicate redemption cannot spend twice", async () => {
  const store = new MemoryStore(); const r = record(); r.paymentStatus = "COMPLETED"; r.remainingCents = 10000; await store.save(r, 0);
  const action = { operationId: "service-1", amountCents: 6000, serviceDelivered: true, expectedVersion: 1 };
  await Promise.all([mutateGift(store, r.id, r => redeemRecord(r, action)), mutateGift(store, r.id, r => redeemRecord(r, action))]);
  const partial = (await store.get("id", r.id))!; assert.equal(partial.remainingCents, 4000); assert.equal(partial.redemptionStatus, "partial"); assert.equal(partial.events.length, 1);
  assert.throws(() => redeemRecord(partial, { ...action, operationId: "service-2", expectedVersion: partial.version, amountCents: 5000 }));
  assert.throws(() => redeemRecord(partial, { ...action, operationId: "service-2", expectedVersion: partial.version, serviceDelivered: false }));
});
test("refund reconciliation reduces available value, freezes use, and never reactivates on payment replay", async t => {
  configure(t); const store = new MemoryStore(); const r = record(); r.paymentStatus = "COMPLETED"; r.paymentId = "payment-1"; r.remainingCents = 10000; await store.save(r, 0);
  t.mock.method(globalThis, "fetch", async () => Response.json({ payment: { id: "payment-1", order_id: "gift-order", location_id: "synthetic-location", status: "COMPLETED", amount_money: { amount: 10000, currency: "USD" }, refunded_money: { amount: 10000, currency: "USD" } } }));
  const refunded = (await reconcileGiftPayment(store, "payment-1"))!; assert.equal(refunded.remainingCents, 0); assert.equal(refunded.paymentStatus, "REFUNDED");
  assert.throws(() => redeemRecord(refunded, { operationId: "service", expectedVersion: refunded.version, amountCents: 1, serviceDelivered: true }));
  assert.equal((await reconcileGiftPayment(store, "payment-1"))!.remainingCents, 0);
});
test("certificate escapes names, excludes buyer/payment data, and labels samples as invalid", () => {
  const r = record(); r.recipientName = '<script>alert("x")</script>';
  const html = certificateHtml(r); assert.ok(!html.includes("<script>")); assert.ok(html.includes("&lt;script&gt;")); assert.ok(!html.includes(r.purchaserEmail)); assert.ok(!html.includes("gift-order"));
  assert.match(certificateHtml(r, true), /SAMPLE — NOT VALID/);
});
