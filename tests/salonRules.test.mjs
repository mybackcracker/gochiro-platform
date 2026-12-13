import assert from "node:assert/strict";
import test from "node:test";
import {
  SALON, emptyRoster, salonPricing, addRegistration, approveRegistration,
  withdrawRegistration, confirmation,
} from "../lib/salonRules.mjs";

const cutoff = Date.parse(SALON.cutoff);
const start = Date.parse(SALON.start);
const patient = (n, kind = "returning") => ({
  name: "Synthetic Patient " + n,
  phone: "555-010-0100",
  email: `synthetic${n}@example.invalid`,
  requestId: "registration-synthetic-" + n,
  kind,
});

test("cutoff is Eastern, inclusive for advance rates, and late first visits cost $70", () => {
  assert.equal(new Date(cutoff).toISOString(), "2026-12-21T23:30:00.000Z");
  const state = emptyRoster();
  const advanceFirst = addRegistration(state, patient(1, "first"), cutoff);
  assert.equal(advanceFirst.fee, 60);
  assert.equal(advanceFirst.status, "confirmed");
  const lateFirst = addRegistration(state, patient(2, "first"), cutoff + 1);
  assert.equal(lateFirst.fee, 70);
  assert.equal(lateFirst.status, "pending");
  const lateReturning = addRegistration(state, patient(3), cutoff + 2);
  assert.equal(lateReturning.fee, 60);
  assert.equal(lateReturning.status, "pending");
  assert.throws(() => addRegistration(state, patient(4), start), /closed/);
});

test("a confirmed first-time participant counts, and withdrawal after cutoff preserves the discount", () => {
  const state = emptyRoster();
  for (let n = 1; n <= 4; ++n) addRegistration(state, patient(n), cutoff - 3);
  const first = addRegistration(state, patient(5, "first"), cutoff - 2);
  assert.equal(first.status, "confirmed");
  const price = salonPricing(state, cutoff + 1);
  assert.equal(price.returning, 50);
  assert.equal(state.rows[0].fee, 40);
  assert.equal(first.fee, 60);
  withdrawRegistration(state, first.requestId, cutoff + 2, "cancelled");
  assert.equal(salonPricing(state, cutoff + 3).returning, 50);
  assert.equal(state.rows[0].fee, 40);
});

test("a withdrawal at the cutoff and a later approval are excluded from the snapshot", () => {
  const state = emptyRoster();
  for (let n = 1; n <= 5; ++n) addRegistration(state, patient(n), cutoff - 3);
  withdrawRegistration(state, patient(5).requestId, cutoff, "cancelled");
  const first = addRegistration(state, patient(6, "first"), cutoff + 1);
  approveRegistration(state, first.requestId, cutoff + 2);
  assert.equal(state.lockedRate, 50);
  assert.equal(salonPricing(state, cutoff + 2).returning, 60);
});

test("advance and late requests use the shared session regardless of roster size", () => {
  const state = emptyRoster();
  for (let n = 1; n <= 25; ++n) {
    const row = addRegistration(state, patient(n, n % 2 ? "first" : "returning"), cutoff);
    assert.equal(row.status, "confirmed");
    assert.equal("minutes" in row, false);
  }
  for (let n = 26; n <= 40; ++n) {
    assert.equal(addRegistration(state, patient(n), cutoff + 1).status, "pending");
  }
  assert.equal(approveRegistration(state, patient(40).requestId, cutoff + 2).status, "confirmed");
  assert.equal(state.rows.length, 40);
});

test("retry is idempotent and does not disclose other registrations", () => {
  const state = emptyRoster();
  const row = addRegistration(state, patient(1), cutoff);
  assert.equal(addRegistration(state, patient(1), cutoff + 1), row);
  assert.equal(state.rows.length, 1);
  assert.throws(() => addRegistration(state, { ...patient(1), email: patient(2).email }, cutoff), /changed/);
  assert.throws(() => addRegistration(state, { ...patient(2), email: patient(1).email }, cutoff), /couldn't accept/);
});

test("messages distinguish approval from receipt and omit the internal end time and cancellation fees", () => {
  const state = emptyRoster();
  const row = addRegistration(state, patient(1, "first"), cutoff + 1);
  const intakeUrl = "https://www.gochiromobile.com/group-intake";
  const pending = confirmation(row, intakeUrl);
  assert.match(pending.text, /pending clinician approval/);
  assert.doesNotMatch(pending.text, /confirmed|group-intake|7:30|cancellation fee/);
  approveRegistration(state, row.requestId, cutoff + 2);
  const approved = confirmation(row, intakeUrl);
  assert.match(approved.text, /Your place is confirmed/);
  assert.ok(approved.text.includes("Complete your intake before the visit: " + intakeUrl));
  assert.doesNotMatch(approved.text, /expires|7:30|cancellation fee/);

  const returning = addRegistration(state, patient(2), cutoff);
  assert.doesNotMatch(confirmation(returning, intakeUrl).text, /group-intake/);
  withdrawRegistration(state, row.requestId, cutoff + 3, "cancelled");
  assert.doesNotMatch(confirmation(row, intakeUrl).text, /group-intake/);
});
