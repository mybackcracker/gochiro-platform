import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { SalonCalendarStore } from "../lib/salonCalendarStore.mjs";
import { addRegistration, emptyRoster, SALON } from "../lib/salonRules.mjs";
import { decodeRoster, encodeRoster } from "../lib/salonRosterEnvelope.mjs";

const now = Date.parse(SALON.cutoff) - 1;
const patient = i => ({
  name: "Synthetic " + i,
  phone: "555-010-0100",
  email: `synthetic${i}@example.invalid`,
  requestId: "synthetic-request-" + i,
  kind: "returning",
});

test("missing Calendar reservation fails without inserting a second event", async () => {
  const transport = {
    async read() { throw Object.assign(new Error("Missing reservation"), { status: 404 }); },
    async compareAndSwap() { assert.fail("must not write"); },
  };
  const store = new SalonCalendarStore(transport, "synthetic-event", emptyRoster);
  await assert.rejects(store.transaction(state => addRegistration(state, patient(1), now)), { status: 404 });
});

test("conditional retries prevent concurrent requests from exceeding capacity", async () => {
  let description = null;
  let revision = 1;
  const transport = {
    async read() { return { etag: String(revision), description }; },
    async compareAndSwap(id, etag, next) {
      assert.equal(id, "synthetic-event");
      if (etag !== String(revision)) throw Object.assign(new Error("Conflict"), { status: 412 });
      description = next;
      revision++;
    },
  };
  const store = new SalonCalendarStore(transport, "synthetic-event", emptyRoster);
  for (let i = 0; i < 5; i++) await store.transaction(state => addRegistration(state, patient(i), now));
  const results = await Promise.allSettled([5, 6, 7].map(i =>
    store.transaction(state => addRegistration(state, patient(i), now))
  ));
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  assert.equal((await store.read()).state.rows.length, 6);
});

test("encrypted roster is bound to its reservation and does not expose participant details", () => {
  const roster = emptyRoster();
  addRegistration(roster, patient(1), now);
  const key = randomBytes(32);
  const reservationId = "synthetic-event";
  const values = encodeRoster(JSON.stringify(roster), key, reservationId);
  const privateProperties = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null));
  assert.doesNotMatch(JSON.stringify(privateProperties), /example.invalid|Synthetic/);
  assert.deepEqual(JSON.parse(decodeRoster(privateProperties, key, reservationId)), roster);
  assert.throws(() => decodeRoster(privateProperties, key, "unrelated-event"));
  assert.throws(() => decodeRoster(privateProperties, randomBytes(32), reservationId));
  assert.equal(decodeRoster({ anotherProperty: "untouched" }, key, reservationId), null);
});
