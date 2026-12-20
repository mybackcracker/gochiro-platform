import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import fs from 'node:fs';
import { createHash, createHmac } from 'node:crypto';

function registry() {
  const rows = [Array(24).fill('header')], cache = new Map();
  let locked = false, writes = 0;
  const key = 'synthetic-registry-secret-32-characters';
  const sheet = {
    getLastRow: () => rows.length,
    getRange(row, col, count, width) {
      assert.equal(locked, true);
      return { getValues: () => rows.slice(row - 1, row - 1 + count).map(r => r.slice(col - 1, col - 1 + width)),
        setValues: values => { writes++; values.forEach((value, i) => { rows[row - 1 + i] = value; }); } };
    },
  };
  const context = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({ getProperty: name => name === 'GIFTS_REGISTRY_SECRET' ? key : 'synthetic-sheet' }) },
    SpreadsheetApp: { openById: () => ({ getSheetByName: () => sheet }), flush() {} },
    LockService: { getScriptLock: () => ({ waitLock: () => { assert.equal(locked, false); locked = true; }, releaseLock: () => { locked = false; } }) },
    Utilities: { base64EncodeWebSafe: bytes => Buffer.from(bytes).toString('base64url'),
      computeHmacSha256Signature: (value, secret) => createHmac('sha256', secret).update(value).digest(),
      computeDigest: (_, value) => createHash('sha256').update(value).digest(), DigestAlgorithm: { SHA_256: 'sha256' } },
    CacheService: { getScriptCache: () => ({ get: key => cache.get(key), put: (key, value) => cache.set(key, value) }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: value => ({ setMimeType: () => JSON.parse(value) }) },
  });
  vm.runInContext(fs.readFileSync('scripts/gift-registry/Code.gs', 'utf8'), context);
  function request(payload, tamper = false) {
    const timestamp = Date.now(), message = JSON.stringify(payload);
    const signature = tamper ? 'forged' : createHmac('sha256', key).update(`${timestamp}.${message}`).digest('base64url');
    return context.doPost({ postData: { contents: JSON.stringify({ timestamp, message, signature }) } });
  }
  return { request, rows, getWrites: () => writes, getLocked: () => locked };
}
function record(id = 'a'.repeat(40)) {
  return { id, version: 1, createdAt: '2026-12-14', purchaserName: '=HYPERLINK("https://example.test")', purchaserEmail: 'buyer@example.test', recipientName: 'Recipient',
    certificateNumber: 'GCM-' + 'A'.repeat(20), quote: { zip: '19014', region: 'West', visit: 'new-patient', coverage: 'Weekday only', amountCents: 10000 },
    paymentStatus: 'PENDING', remainingCents: 0, refundedCents: 0, delivery: 'pending', redemptionStatus: 'unused' };
}
test('registry rejects a forged envelope without reading or writing data', () => {
  const r = registry(); assert.ok(r.request({ action: 'get', field: 'id', value: 'x' }, true).error); assert.equal(r.getWrites(), 0); assert.equal(r.getLocked(), false);
});
test('registry serializes writes, rejects stale versions, and escapes spreadsheet formulas', () => {
  const r = registry(), value = record();
  assert.equal(r.request({ action: 'save', record: value, expectedVersion: 0 }).saved, true);
  assert.ok(r.rows[1][3].startsWith("'="));
  assert.equal(r.request({ action: 'save', record: value, expectedVersion: 0 }).saved, false);
  const loaded = r.request({ action: 'get', field: 'id', value: value.id }).record;
  assert.equal(loaded.purchaserName, value.purchaserName); assert.equal(loaded.version, 1); assert.equal(r.getLocked(), false);
});
test('registry forbids duplicate certificate and order identifiers across purchases', () => {
  const r = registry(), a = record(); a.orderId = 'order-1';
  assert.equal(r.request({ action: 'save', record: a, expectedVersion: 0 }).saved, true);
  const b = record('b'.repeat(40)); assert.ok(r.request({ action: 'save', record: b, expectedVersion: 0 }).error);
  b.certificateNumber = 'GCM-' + 'B'.repeat(20); b.orderId = 'order-1';
  assert.ok(r.request({ action: 'save', record: b, expectedVersion: 0 }).error); assert.equal(r.getWrites(), 1);
});
