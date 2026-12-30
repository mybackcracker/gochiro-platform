import { strict as assert } from "node:assert";
import { test } from "node:test";
import { acceptGroupCheckIn, checkInPage, rosterRecord } from "../lib/groupCheckIn";

const url = "https://www.gochiromobile.com/group-check-in";
const now = new Date("2026-12-31T01:10:00Z");
function post(body: string, origin = new URL(url).origin) {
  return new Request(url, {
    method: "POST",
    headers: { origin, "content-type": "application/x-www-form-urlencoded" },
    body,
  });
}

test("records one Eastern day with a normalized name, without exposing it in the confirmation", async () => {
  const rows: string[][] = [];
  const result = await acceptGroupCheckIn(post("firstName=Test&lastName=O%27Brien"), now, true, async row => { rows.push(row); });
  assert.equal(result.status, 303);
  assert.equal(result.headers.get("location"), "/group-check-in?checked-in=1");
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], ["2026-12-30", "8:10 PM EST", "Test", "O'Brien"]);
  assert.equal(await result.text(), "");
  const confirmation = await checkInPage("complete", now).text();
  assert.match(confirmation, /href="\/intake"/);
  assert.doesNotMatch(confirmation, /O'Brien|Daily Roster|gtag/);
});

test("does not write when disabled, invalid, cross-site, or over the body limit", async () => {
  const write = async () => { assert.fail("unexpected write"); };
  assert.equal((await acceptGroupCheckIn(post("firstName=Test&lastName=Example"), now, false, write)).status, 503);
  assert.equal((await acceptGroupCheckIn(post("firstName=&lastName=Example"), now, true, write)).status, 400);
  assert.equal((await acceptGroupCheckIn(post("firstName=Test&lastName=Example&website=bot"), now, true, write)).status, 400);
  assert.equal((await acceptGroupCheckIn(post("firstName=Test&lastName=Example", "https://other.example"), now, true, write)).status, 403);
  assert.equal((await acceptGroupCheckIn(post("firstName=" + "x".repeat(2048)), now, true, write)).status, 400);
  assert.equal(rosterRecord(new URLSearchParams("firstName=%3D1&lastName=Example"), now), null);
});

test("does not claim success or retry an uncertain write", async () => {
  let calls = 0;
  const r = await acceptGroupCheckIn(post("firstName=Test&lastName=Example"), now, true, async () => {
    calls++;
    throw new Error("timeout");
  });
  assert.equal(calls, 1);
  assert.equal(r.status, 503);
  assert.match(await r.text(), /couldn’t confirm your check-in/);
});

test("shows the Eastern visit date and excludes third-party scripts from check-in", async () => {
  const page = checkInPage("form", now);
  assert.match(page.headers.get("content-security-policy") ?? "", /default-src 'none'/);
  assert.match(page.headers.get("cache-control") ?? "", /no-store/);
  assert.match(await page.text(), /December 30, 2026/);
});
