import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { normalizeGiftCode, normalizeGiftZip, giftVisitAllowed, validGiftEntitlement } from "../lib/giftRedemption";
import { hashGiftCode } from "../lib/giftLedger";

const code = "GCM-0123456789ABCDEF01234567";
const hash = hashGiftCode(code);
test("gift redemption requires exact supported ZIP, covered visit and weekday", () => {
  assert.equal(normalizeGiftCode(code.toLowerCase()), code);
  assert.equal(normalizeGiftCode("12345"), null);
  assert.equal(normalizeGiftCode(" move-48 27 "), "MOVE4827");
  assert.equal(normalizeGiftZip(" 19014 "), "19014");
  assert.equal(normalizeGiftZip("19103"), null);
  assert.equal(giftVisitAllowed("19014", "new-patient", "West", 1), true);
  assert.equal(giftVisitAllowed("19014", "maintenance", "West", 5), true);
  assert.equal(giftVisitAllowed("19014", "maintenance", "West", 6), false);
  assert.equal(giftVisitAllowed("19014", "priority-standard", "West", 1), false);
  assert.equal(giftVisitAllowed("19014", "new-patient", "East", 1), false);
  assert.equal(giftVisitAllowed("19003", "maintenance", "MainLine", 1), false);
  assert.equal(giftVisitAllowed("19003", "new-patient", "MainLine", 1), true);
  assert.equal(validGiftEntitlement({ visit: "new-patient", remaining: 2 }), false);
  assert.equal(validGiftEntitlement({ visit: "maintenance", remaining: 2 }), true);
});

type Request = Record<string, unknown>;
type Result = { ok: boolean; reason?: string; gift?: { visit: string; remaining: number } };

function fakeLedger(visit: string, credits: string) {
  const gift = [["Code hash", "Service ZIP", "Visit type", "Credits", "Status", "Square payment ID"], [hash, "19014", visit, credits, "ACTIVE", "synthetic-payment"]];
  const reservations = [["Reservation ID", "Code hash", "Appointment start UTC", "Status", "Created UTC", "Confirmed UTC"]];
  const delivery = [["Square payment ID", "Delivery state", "Updated UTC"]];
  const sheets = new Map([["Gift Credits", gift], ["Gift Reservations", reservations], ["Gift Delivery", delivery]]);
  const cache = new Map<string, string>();
  const context = vm.createContext({
    CacheService: { getScriptCache: () => ({ get: (key: string) => cache.get(key) || null, put: (key: string, value: string) => cache.set(key, value) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => "fake-sheet" }) },
    SpreadsheetApp: {
      openById: () => ({ getSheetByName: (name: string) => {
        const rows = sheets.get(name)!;
        return {
          getLastRow: () => rows.length,
          appendRow: (row: string[]) => rows.push(row),
          getRange: (row: number, col: number, count: number, width: number) => ({
            getDisplayValues: () => rows.slice(row - 1, row - 1 + count).map(r => r.slice(col - 1, col - 1 + width)),
            setValues: (values: string[][]) => values.forEach((v, i) => rows[row - 1 + i].splice(col - 1, width, ...v)),
          }),
        };
      }}),
      flush: () => {},
    },
  });
  vm.runInContext(readFileSync("scripts/apps-script/gift-ledger.gs", "utf8"), context);
  const invoke = (r: Request): Result => JSON.parse(JSON.stringify(context.giftTransaction_(r)));
  const validate = (zip = "19014") => invoke({ action: "validate", codeHash: hash, zip });
  const reserve = (reservationId: string, start: string, requestedVisit = visit) => invoke({ action: "reserve", codeHash: hash, zip: "19014", visit: requestedVisit, reservationId, start });
  return { gift, reservations, delivery, invoke, validate, reserve };
}

const first = "01234567-0123-4123-8123-012345678901";
const second = "01234567-0123-4123-8123-012345678902";
const third = "01234567-0123-4123-8123-012345678903";
const start1 = "2027-01-04T15:00:00.000Z";
const start2 = "2027-01-05T15:00:00.000Z";

test("single-visit certificate cannot be booked twice, even before confirmation", () => {
  const ledger = fakeLedger("new-patient", "1");
  assert.deepEqual(ledger.validate(), { ok: true, gift: { visit: "new-patient", remaining: 1 } });
  assert.equal(ledger.validate("19003").ok, false);
  assert.equal(ledger.reserve(first, start1, "maintenance").ok, false);
  assert.equal(ledger.reserve(first, start1).ok, true);
  assert.equal(ledger.validate().ok, false);
  assert.equal(ledger.reserve(second, start2).ok, false);
  assert.equal(ledger.invoke({ action: "confirm", reservationId: first }).ok, true);
  assert.equal(ledger.invoke({ action: "confirm", reservationId: first }).ok, true);
  assert.equal(ledger.reservations.length, 2);
});

test("maintenance package supports two distinct appointments, duplicates fail closed", () => {
  const ledger = fakeLedger("maintenance", "2");
  assert.equal(ledger.reserve(first, start1).ok, true);
  assert.equal(ledger.reserve(first, start2).ok, false);
  assert.equal(ledger.reserve(second, start1).ok, false);
  assert.equal(ledger.validate().gift?.remaining, 1);
  assert.equal(ledger.reserve(second, start2).ok, true);
  assert.equal(ledger.reserve(third, "2027-01-06T15:00:00.000Z").ok, false);
  ledger.reservations[1][3] = "RELEASED";
  assert.equal(ledger.validate().gift?.remaining, 1);
  assert.equal(ledger.reserve(third, "2027-01-06T15:00:00.000Z").ok, true);
});

test("voided credits and duplicate payment references are not redeemable", () => {
  const ledger = fakeLedger("new-patient", "1");
  ledger.gift[1][4] = "VOID";
  assert.equal(ledger.validate().ok, false);
  ledger.gift[1][4] = "ACTIVE";
  ledger.gift.push(["a".repeat(64), "19014", "new-patient", "1", "ACTIVE", "synthetic-payment"]);
  assert.equal(ledger.validate().ok, false);
});

test("verified payment produces just one credit and one delivery hold", () => {
  const ledger = fakeLedger("new-patient", "1");
  const request = {action: "issue", codeHash: "a".repeat(64), zip: "19014", paymentId: "new-verified-payment"};
  assert.deepEqual(ledger.invoke(request), {ok: true, delivery: "send"});
  assert.deepEqual(ledger.invoke(request), {ok: true, delivery: "pending"});
  assert.equal(ledger.gift.length, 3);
  assert.equal(ledger.delivery.length, 2);
  assert.deepEqual(ledger.invoke({...request, codeHash: "b".repeat(64)}), {ok: true, delivery: "pending"});
  assert.equal(ledger.invoke({action: "markSent", paymentId: request.paymentId}).ok, true);
  assert.deepEqual(ledger.invoke(request), {ok: true, delivery: "sent"});
  assert.equal(ledger.gift.length, 3);
});

test("collision and release are safe", () => {
  const ledger = fakeLedger("new-patient", "1");
  assert.deepEqual(ledger.invoke({action:"issue", codeHash:hash, zip:"19014", paymentId:"different"}), {ok:false, reason:"collision"});
  assert.equal(ledger.reserve(first,start1).ok,true);
  assert.equal(ledger.invoke({action:"release",reservationId:first}).ok,true);
  assert.equal(ledger.reserve(second,start2).ok,true);
  assert.equal(ledger.invoke({action:"confirm",reservationId:second}).ok,true);
  assert.equal(ledger.invoke({action:"release",reservationId:second}).ok,false);
});
test("ledger throttles repeated ZIP failures", () => {
  const ledger = fakeLedger("new-patient","1");
  for(let i=0;i<20;i++) assert.equal(ledger.validate("19003").ok,false);
  assert.equal(ledger.validate("19003").reason,"rate_limited");
});
