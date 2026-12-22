import test from "node:test";
import assert from "node:assert/strict";
import { GIFT_CHECKOUTS, giftCheckoutFor, giftCheckoutLink, giftProgramReady, giftQuote, type GiftCheckouts } from "../lib/giftCertificates";
import { PAYMENT_LINKS, ZIPS, priceFor, tierForRegion } from "../lib/gochiro";
// Synthetic URLs only; tests must never call Square.
const configured: GiftCheckouts = {
  standard: { price: 100, url: "https://square.link/u/TestStandard" },
  premium: { price: 160, url: "https://square.link/u/TestPremium" },
};
test("all booking ZIPs use canonical region and weekday first-visit price", () => {
  for (const [region, zips] of Object.entries(ZIPS)) {
    for (const zip of zips) {
      const quote = giftQuote(zip);
      assert.ok(quote);
      assert.equal(quote.region, region);
      assert.equal(quote.price, priceFor(quote.region, "new-patient"));
      assert.equal(quote.tier, tierForRegion(quote.region));
      assert.equal(giftCheckoutLink(zip, configured), configured[quote.tier].url);
    }
  }
});
test("unsupported and malformed ZIP codes cannot purchase", () => {
  for (const zip of ["", "1901", "190140", "19014-1234", "19103", "19703", "19810", "99999", "abcde"]) {
    assert.equal(giftQuote(zip), null, zip);
    assert.equal(giftCheckoutLink(zip, configured), null, zip);
  }
  assert.equal(giftQuote(" 19014 ")?.price, 100);
});
test("missing, stale, invalid, duplicative and regular payment links fail closed", () => {
  assert.equal(giftProgramReady(configured), true);
  for (const url of ["", "http://square.link/u/TestPremium", "https://square.link.evil.test/u/TestPremium", "https://square.link/u/TestPremium?x=1", "https://square.link/", configured.standard.url, PAYMENT_LINKS.premium["new-patient"]]) {
    const bad = { ...configured, premium: { price: 160, url } };
    assert.equal(giftCheckoutLink("19014", bad), null, url);
  }
  const stale = { ...configured, premium: { price: 140, url: configured.premium.url } };
  assert.equal(giftCheckoutFor("19003", stale), null);
  assert.equal(giftCheckoutLink("19014", stale), null);
  for (const tier of ["standard", "premium"] as const) {
    assert.notEqual(GIFT_CHECKOUTS[tier].url, PAYMENT_LINKS[tier]["new-patient"]);
  }
});
