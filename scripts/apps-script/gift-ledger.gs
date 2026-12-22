// Bound to the practice's restricted purchase ledger. No names, addresses,
// clinical information or raw certificate codes are accepted by the web app.
// Set GIFT_LEDGER_SECRET (64 lowercase hex chars) and GIFT_LEDGER_SHEET_ID in
// Script Properties before deploying. Run setupGiftLedger once as owner.
const GIFT_HEADERS = ["Code hash", "Service ZIP", "Visit type", "Credits", "Status", "Square payment ID"];
const DELIVERY_HEADERS = ["Square payment ID", "Delivery state", "Updated UTC"];
const RESERVATION_HEADERS = ["Reservation ID", "Code hash", "Appointment start UTC", "Status", "Created UTC", "Confirmed UTC"];

function giftSheet_(name, headers) {
  const id = PropertiesService.getScriptProperties().getProperty("GIFT_LEDGER_SHEET_ID");
  if (!id) throw Error("Ledger not configured");
  const sheet = SpreadsheetApp.openById(id).getSheetByName(name);
  if (!sheet || JSON.stringify(sheet.getRange(1, 1, 1, headers.length).getDisplayValues()[0]) !== JSON.stringify(headers)) {
    throw Error("Invalid ledger schema");
  }
  return sheet;
}

function setupGiftLedger() {
  const id = PropertiesService.getScriptProperties().getProperty("GIFT_LEDGER_SHEET_ID");
  if (!id) throw Error("Set GIFT_LEDGER_SHEET_ID");
  const book = SpreadsheetApp.openById(id);
  [["Gift Credits", GIFT_HEADERS], ["Gift Reservations", RESERVATION_HEADERS], ["Gift Delivery", DELIVERY_HEADERS]].forEach(([name, headers]) => {
    if (book.getSheetByName(name)) {
      giftSheet_(name, headers);
      return;
    }
    const sheet = book.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold");
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, sheet.getMaxRows(), headers.length).setNumberFormat("@");
    sheet.autoResizeColumns(1, headers.length);
  });
}

function giftHex_(bytes) {
  return bytes.map(n => ("0" + ((n + 256) % 256).toString(16)).slice(-2)).join("");
}

function giftEqual_(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function giftResult_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

function giftRows_(sheet, width) {
  return sheet.getLastRow() < 2 ? [] : sheet.getRange(2, 1, sheet.getLastRow() - 1, width).getDisplayValues();
}

// Runs with a script-wide lock, including reads. Only this script should
// write reservations. Reconcile holds manually before releasing a credit.
function giftTransaction_(request) {
  const credits = giftSheet_("Gift Credits", GIFT_HEADERS);
  const reservations = giftSheet_("Gift Reservations", RESERVATION_HEADERS);
  const records = giftRows_(reservations, RESERVATION_HEADERS.length);
  const invalid = { ok: false, reason: "invalid" };
  const conflict = { ok: false, reason: "conflict" };

  // Only the website's authenticated server can issue a credit, after it
  // verifies the actual Square payment. Never trust a browser redirect.
  if (["issue", "markSent"].includes(request.action)) {
    if (typeof request.paymentId !== "string" || !/^[A-Za-z0-9_-]{1,192}$/.test(request.paymentId)) return invalid;
    const delivery = giftSheet_("Gift Delivery", DELIVERY_HEADERS);
    const deliveries = giftRows_(delivery, DELIVERY_HEADERS.length);
    const matches = deliveries.map((row, i) => ({ row, i })).filter(x => x.row[0] === request.paymentId);
    if (matches.length > 1) return conflict;
    if (request.action === "markSent") {
      if (matches.length !== 1 || !["SENDING", "SENT"].includes(matches[0].row[1])) return conflict;
      delivery.getRange(matches[0].i + 2, 2, 1, 2).setValues([["SENT", new Date().toISOString()]]);
      SpreadsheetApp.flush();
      return { ok: true };
    }
    if (!/^[0-9a-f]{64}$/.test(request.codeHash || "") || !/^\d{5}$/.test(request.zip || "")) return invalid;
    const rows = giftRows_(credits, GIFT_HEADERS.length);
    const paymentRows = rows.filter(row => row[5] === request.paymentId);
    if (paymentRows.length > 1) return conflict;
    if (paymentRows.length === 1) {
      const existing = paymentRows[0];
      if (existing[1] !== request.zip) return conflict;
      if (matches.length === 1) {
        if (matches[0].row[1] === "SENT") return { ok: true, delivery: "sent" };
        if (matches[0].row[1] === "SENDING") return { ok: true, delivery: "pending" };
        return conflict;
      }
      if (existing[0] !== request.codeHash) return { ok: false, reason: "collision" };
    }
    if (rows.some(row => row[0] === request.codeHash && row[5] !== request.paymentId)) return { ok: false, reason: "collision" };
    const found = rows.filter(row => row[0] === request.codeHash || row[5] === request.paymentId);
    if (found.length > 1) return conflict;
    if (found.length === 1 &&
      JSON.stringify(found[0]) !== JSON.stringify([request.codeHash, request.zip, "new-patient", "1", "ACTIVE", request.paymentId])) return conflict;
    if (matches.length === 1) {
      if (found.length !== 1) return conflict;
      if (matches[0].row[1] === "SENT") return { ok: true, delivery: "sent" };
      if (matches[0].row[1] === "SENDING") return { ok: true, delivery: "pending" };
      return conflict;
    }
    if (!found.length) {
      credits.appendRow([request.codeHash, request.zip, "new-patient", "1", "ACTIVE", request.paymentId]);
      SpreadsheetApp.flush();
    }
    // Hold the one-time delivery before calling Gmail. An ambiguous send
    // is reconciled by the practice, never retried to a new destination.
    delivery.appendRow([request.paymentId, "SENDING", new Date().toISOString()]);
    SpreadsheetApp.flush();
    return { ok: true, delivery: "send" };
  }

  if (["confirm", "release"].includes(request.action)) {
    if (!/^[0-9a-f-]{36}$/.test(request.reservationId || "")) return invalid;
    const matches = records.map((row, i) => ({ row, i })).filter(x => x.row[0] === request.reservationId);
    if (matches.length !== 1) return invalid;
    const match = matches[0];
    if (request.action === "release") {
      if (match.row[3] === "RELEASED") return { ok: true };
      if (match.row[3] !== "HELD") return invalid;
      reservations.getRange(match.i + 2, 4, 1, 1).setValues([["RELEASED"]]);
      SpreadsheetApp.flush();
      return { ok: true };
    }
    if (match.row[3] === "BOOKED") return { ok: true };
    if (match.row[3] !== "HELD") return invalid;
    reservations.getRange(match.i + 2, 4, 1, 3).setValues([["BOOKED", match.row[4], new Date().toISOString()]]);
    SpreadsheetApp.flush();
    return { ok: true };
  }

  if (!["validate", "reserve"].includes(request.action) ||
      !/^[0-9a-f]{64}$/.test(request.codeHash || "") || !/^\d{5}$/.test(request.zip || "")) return invalid;
  const cache = CacheService.getScriptCache();
  const now = Date.now();
  const keys = ["gift-fail-global", "gift-fail-zip-" + request.zip];
  const windows = keys.map(key => JSON.parse(cache.get(key) || "[]").filter(t => t > now - 900000));
  if (windows[0].length >= 60 || windows[1].length >= 20) return {ok: false, reason: "rate_limited"};
  const failed = (result) => {
    keys.forEach((key, i) => cache.put(key, JSON.stringify(windows[i].concat(now)), 900));
    return result;
  };
  const allCredits = giftRows_(credits, GIFT_HEADERS.length);
  const matches = allCredits.filter(row => row[0] === request.codeHash);
  if (matches.length !== 1) return failed(invalid);
  const [hash, zip, visit, total, status, paymentId] = matches[0];
  // Duplicate payment IDs or credit hashes must fail closed.
  if (zip !== request.zip || status !== "ACTIVE" || !paymentId ||
      allCredits.filter(row => row[5] === paymentId).length !== 1 ||
      !((visit === "new-patient" && total === "1") || (visit === "maintenance" && total === "2"))) return failed(invalid);
  const related = records.filter(row => row[1] === hash);
  if (related.some(row => !["HELD", "BOOKED", "RELEASED", "USED"].includes(row[3]))) return failed(invalid);
  const used = related.filter(row => row[3] !== "RELEASED");
  const remaining = Number(total) - used.length;
  if (remaining < 1) return failed(invalid);
  if (request.action === "validate") return { ok: true, gift: { visit, remaining } };

  if (request.visit !== visit || !/^[0-9a-f-]{36}$/.test(request.reservationId || "") ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(request.start || "") ||
      !Number.isFinite(Date.parse(request.start))) return failed(invalid);
  if (records.some(row => row[0] === request.reservationId) ||
      used.some(row => row[2] === request.start)) return failed(conflict);
  reservations.appendRow([request.reservationId, hash, request.start, "HELD", new Date().toISOString(), ""]);
  SpreadsheetApp.flush();
  return { ok: true };
}

function doPost(e) {
  let lock;
  try {
    const secret = PropertiesService.getScriptProperties().getProperty("GIFT_LEDGER_SECRET");
    if (!/^[0-9a-f]{64}$/.test(secret || "")) throw Error("Not configured");
    const envelope = JSON.parse(e.postData.contents);
    if (typeof envelope.payload !== "string" || envelope.payload.length > 2048 ||
        !giftEqual_(giftHex_(Utilities.computeHmacSha256Signature(envelope.payload, secret)), envelope.signature)) {
      return giftResult_({ ok: false, reason: "invalid" });
    }
    const request = JSON.parse(envelope.payload);
    if (!Number.isFinite(request.timestamp) || Math.abs(Date.now() - request.timestamp) > 5 * 60 * 1000) {
      return giftResult_({ ok: false, reason: "invalid" });
    }
    lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) throw Error("Ledger busy");
    return giftResult_(giftTransaction_(request));
  } catch (_) {
    // No sensitive inputs logged, and an operational error is distinct
    // from an invalid certificate.
    return giftResult_({ ok: false, reason: "unavailable" });
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}
