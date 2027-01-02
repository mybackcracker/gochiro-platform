import assert from "node:assert/strict";
import test from "node:test";
import { giftPrice } from "../lib/giftPricing";
import { groupVisitTotal, priceForDate } from "../lib/gochiro";

test("gift prices match regular group rates across day, ZIP and headcount", () => {
  const regions = [{ zip: "19014", region: "West" }, { zip: "19382", region: "WestChester" }] as const;
  const days = [{ day: "weekday", date: "2026-12-07" }, { day: "saturday", date: "2026-12-12" },
    { day: "sunday", date: "2026-12-13" }] as const;
  for (const { zip, region } of regions) {
    for (const { day, date } of days) {
      for (let count = 2; count <= 6; count++) {
        for (let newCount = 0; newCount <= count; newCount++) {
          const result = giftPrice({ zip, count, newCount, day, amount: 1 });
          assert.equal(result.status, "priced");
          if (result.status === "priced") {
            assert.equal(result.amount, groupVisitTotal(region, { newCount, existingCount: count - newCount }, date));
          }
        }
      }
    }
  }
});

test("single-visit gifts respect existing rates and Sunday restrictions", () => {
  const price = giftPrice({ zip: "19014", count: 1, newCount: 1, day: "sunday" });
  assert.equal(price.status, "priced");
  if (price.status === "priced") assert.equal(price.amount, priceForDate("West", "new-patient", "2026-12-13"));
  assert.equal(giftPrice({ zip: "19014", count: 1, newCount: 0, day: "sunday" }).status, "quote");
});

test("incomplete quotes and unsupported locations cannot be prepaid", () => {
  const selection = { zip: "19014", count: 2, newCount: 1, day: "weekday" };
  assert.equal(giftPrice({ ...selection, newCount: null }).status, "quote");
  assert.equal(giftPrice({ ...selection, day: "" }).status, "quote");
  assert.equal(giftPrice({ ...selection, zip: "19103" }).status, "quote");
  assert.equal(giftPrice({ ...selection, zip: "19703" }).status, "outside-pa");
  assert.equal(giftPrice({ ...selection, count: 7 }).status, "invalid");
  assert.equal(giftPrice({ ...selection, newCount: 3 }).status, "invalid");
  assert.equal(giftPrice({ ...selection, day: "toString" }).status, "invalid");
});
