import assert from "node:assert/strict";
import { createCipheriv, randomBytes, randomUUID } from "node:crypto";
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

test("conditional retries keep concurrent registrations from overwriting each other", async () => {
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
  assert.equal(results.filter(result => result.status === "fulfilled").length, 3);
  assert.equal((await store.read()).state.rows.length, 8);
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

test("the compressed roster holds 100 registrations with delivery records", () => {
  const roster = emptyRoster();
  for (let i = 0; i < 100; i++) {
    const row = addRegistration(roster, { ...patient(i), requestId: randomUUID() }, now);
    row.intakeReference = randomUUID();
    row.mail = ["patient", "practice"].map(recipient => ({
      id: randomUUID(), recipient, stage: "confirmed", status: "sent", claimedAt: now + i,
    }));
  }
  const key = randomBytes(32);
  const reservationId = "synthetic-event";
  const properties = Object.fromEntries(
    Object.entries(encodeRoster(JSON.stringify(roster), key, reservationId)).filter(([, value]) => value)
  );
  assert.deepEqual(JSON.parse(decodeRoster(properties, key, reservationId)), roster);
});

test("the decoder reads earlier encrypted JSON rosters", () => {
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const reservationId = "synthetic-event";
  const roster = JSON.stringify(emptyRoster());
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(reservationId));
  const ciphertext = Buffer.concat([cipher.update(roster, "utf8"), cipher.final()]);
  const oldEnvelope = Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64url");
  assert.equal(decodeRoster({ gcmSal100: oldEnvelope }, key, reservationId), roster);
});
