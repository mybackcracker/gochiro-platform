import test from "node:test";
import assert from "node:assert/strict";
import { decodeGiftSession, encodeGiftSession, giftCodeForPayment, isVerifiedGiftPayment, normalizeGiftDelivery, renderGiftEmail, type GiftSession, type SquareGiftPayment } from "../lib/giftPurchaseCore";

const secret = "a".repeat(64);
const session: GiftSession = { orderId: "synthetic-order", zip: "19014", amount: 10000, environment: "sandbox", expires: 200000 };
const money = { amount: 10000, currency: "USD" };
const payment: SquareGiftPayment = { id: "synthetic-payment", order_id: session.orderId, location_id: "location", status: "COMPLETED", amount_money: money, total_money: money };
test("gift session binds order, price and ZIP; expires and rejects tampering", () => {
  const token = encodeGiftSession(session, secret);
  assert.deepEqual(decodeGiftSession(token, secret, 100000), session);
  assert.equal(decodeGiftSession(token, secret, 200000), null);
  assert.equal(decodeGiftSession(token, "b".repeat(64), 100000), null);
  const [data, sig] = token.split(".");
  const tampered = Buffer.from(JSON.stringify({...session, amount: 16000})).toString("base64url") + "." + sig;
  assert.equal(decodeGiftSession(tampered, secret, 100000), null);
  assert.equal(decodeGiftSession(data + "." + sig.slice(1), secret, 100000), null);
});
test("only the completed exact unrefunded payment for the signed order and location is accepted", () => {
  assert.equal(isVerifiedGiftPayment(payment, session, "location"), true);
  for (const bad of [
    {...payment, status: "APPROVED"}, {...payment, status: "FAILED"}, {...payment, order_id: "other"},
    {...payment, location_id: "other"}, {...payment, amount_money: {amount: 16000, currency: "USD"}},
    {...payment, total_money: {amount: 10000, currency: "CAD"}}, {...payment, refunded_money: {amount: 1, currency: "USD"}},
    {...payment, tip_money: {amount: 100, currency: "USD"}}, {...payment, refund_ids: ["refund"]},
  ]) assert.equal(isVerifiedGiftPayment(bad, session, "location"), false);
});
test("one deterministic unguessable certificate per payment; HTML names escaped and price omitted", () => {
  const code = giftCodeForPayment("synthetic-payment", secret);
  assert.match(code, /^GCM-[A-F0-9]{24}$/);
  assert.equal(giftCodeForPayment("synthetic-payment", secret), code);
  assert.notEqual(giftCodeForPayment("another-payment", secret), code);
  const person = normalizeGiftDelivery({recipient: "<Alex>", purchaser: "Sam & Kim", destination: "recipient", email: "example@example.com"})!;
  const rendered = renderGiftEmail(person, "19014", code);
  assert.match(rendered.html, /&lt;Alex&gt;/);
  assert.match(rendered.html, /Sam &amp; Kim/);
  assert.ok(!rendered.html.includes("<Alex>"));
  assert.ok(!rendered.text.includes("$100"));
  assert.ok(rendered.text.includes(code));
  assert.ok(rendered.html.includes("book?start=gift"));
  assert.equal(normalizeGiftDelivery({...person, email: "one@example.com,two@example.com"}), null);
  assert.equal(normalizeGiftDelivery({...person, email: "one@example.com\r\nBcc: bad@example.com"}), null);
  assert.equal(normalizeGiftDelivery({...person, recipient: "  "}), null);
});
