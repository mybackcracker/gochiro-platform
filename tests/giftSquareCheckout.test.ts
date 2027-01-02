import assert from "node:assert/strict";
import test from "node:test";
import { createSquareCheckout } from "../lib/squareCheckout";

test("a gift uses a fixed-amount Square checkout and a distinct reference", async (context) => {
  const previousEnv = process.env;
  process.env = {
    ...previousEnv,
    SQUARE_ENVIRONMENT: "sandbox",
    SQUARE_ACCESS_TOKEN: "test-token",
    SQUARE_LOCATION_ID: "test-location",
  };
  context.after(() => { process.env = previousEnv; });

  const redirectUrl = "https://www.gochiromobile.com/gift/checkout";
  const name = "Go Chiro Mobile Gift Visit for 2";
  const note = "Gift abc123 | Weekday | West | 2 total / 1 first-time visits";
  let called = false;
  context.mock.method(globalThis, "fetch", async (url: string, request: RequestInit) => {
    called = true;
    assert.equal(url, "https://connect.squareupsandbox.com/v2/online-checkout/payment-links");
    const body = JSON.parse(String(request.body));
    assert.deepEqual(body.quick_pay, {
      name,
      location_id: "test-location",
      price_money: { amount: 12000, currency: "USD" },
    });
    assert.equal(body.idempotency_key, "gift-test");
    assert.equal(body.payment_note, note);
    assert.deepEqual(body.checkout_options, { redirect_url: redirectUrl });
    return Response.json({ payment_link: { url: "https://example.com/checkout" } });
  });
  const checkout = await createSquareCheckout({ amount: 120, name, note, redirectUrl, idempotencyKey: "gift-test" });
  assert.equal(called, true);
  assert.equal(checkout.amount, 120);
  assert.equal(checkout.url, "https://example.com/checkout");
});
