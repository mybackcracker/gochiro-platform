/** Dedicated gift registry. Never install in a scheduler/intake script project. */
var GIFT_COLUMNS = ['Purchase ID','Version','Purchase date','Purchaser name','Purchaser email','Recipient name','ZIP','Region','Visit','Coverage','Amount paid (cents)','Payment ID','Order ID','Payment link ID','Checkout URL','Payment status','Delivery status','Redemption status','Redemption date','Remaining cents','Refunded cents','Refund hold','Cancelled','Record JSON'];

function initializeGiftRegistry() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('GIFTS_REGISTRY_SECRET')) throw new Error('Set a secret of at least 32 characters in Script Properties first.');
  if (props.getProperty('GIFTS_SPREADSHEET_ID')) throw new Error('Registry already configured; do not create a duplicate.');
  var book = SpreadsheetApp.create('Go Chiro Mobile — Gift Certificate Registry');
  var sheet = book.getSheets()[0];
  sheet.setName('Gift certificates');
  sheet.appendRow(GIFT_COLUMNS);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, GIFT_COLUMNS.length).setFontWeight('bold').setBackground('#142a3c').setFontColor('#ffffff');
  props.setProperty('GIFTS_SPREADSHEET_ID', book.getId());
  // Leave the spreadsheet private. Share only with specifically authorized practice staff.
}

function doPost(e) {
  try {
    if (!e || !e.postData || e.postData.contents.length > 65536) throw new Error('Invalid request');
    var envelope = JSON.parse(e.postData.contents);
    var key = PropertiesService.getScriptProperties().getProperty('GIFTS_REGISTRY_SECRET');
    if (!key || key.length < 32 || typeof envelope.message !== 'string' || typeof envelope.timestamp !== 'number' ||
        Math.abs(Date.now() - envelope.timestamp) > 300000) throw new Error('Unauthorized');
    var expected = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(String(envelope.timestamp) + '.' + envelope.message, key)).replace(/=+$/, '');
    if (!constantTimeEqual_(expected, envelope.signature)) throw new Error('Unauthorized');
    var payload = JSON.parse(envelope.message);
    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try { return giftJson_(giftRegistryAction_(payload)); }
    finally { lock.releaseLock(); }
  } catch (_) { return giftJson_({ error: 'Registry request rejected' }); }
}

function giftRegistryAction_(payload) {
  var id = PropertiesService.getScriptProperties().getProperty('GIFTS_SPREADSHEET_ID');
  if (!id) throw new Error('Registry not initialized');
  var sheet = SpreadsheetApp.openById(id).getSheetByName('Gift certificates');
  var last = sheet.getLastRow();
  var rows = last > 1 ? sheet.getRange(2, 1, last - 1, GIFT_COLUMNS.length).getValues() : [];
  var records = rows.map(function(row) { return JSON.parse(row[GIFT_COLUMNS.length - 1]); });
  if (payload.action === 'get') {
    if (['id','orderId','certificateNumber'].indexOf(payload.field) < 0 || typeof payload.value !== 'string' || !payload.value) throw new Error('Invalid lookup');
    return { record: records.find(function(r) { return r[payload.field] === payload.value; }) || null };
  }
  if (payload.action !== 'save') throw new Error('Invalid action');
  var r = payload.record;
  if (!r || !/^[A-Za-z0-9_-]{40}$/.test(r.id) || !Number.isInteger(payload.expectedVersion) || r.version !== payload.expectedVersion + 1 ||
      !/^GCM-[A-F0-9]{20}$/.test(r.certificateNumber) || !r.quote || !Number.isInteger(r.quote.amountCents)) throw new Error('Invalid record');
  var index = records.findIndex(function(current) { return current.id === r.id; });
  if ((index < 0 ? 0 : records[index].version) !== payload.expectedVersion) return { saved: false };
  if (records.some(function(current) { return current.id !== r.id &&
      (current.certificateNumber === r.certificateNumber || (r.orderId && current.orderId === r.orderId) || (r.paymentId && current.paymentId === r.paymentId)); })) throw new Error('Duplicate identifier');
  if (index < 0) {
    var cache = CacheService.getScriptCache();
    var rateKey = 'gift-rate-' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, r.purchaserEmail.toLowerCase()));
    var count = Number(cache.get(rateKey) || 0);
    if (count >= 10) throw new Error('Purchase rate limit');
    cache.put(rateKey, String(count + 1), 3600);
  }
  var values = [r.id,r.version,r.createdAt,r.purchaserName,r.purchaserEmail,r.recipientName,r.quote.zip,r.quote.region,r.quote.visit,r.quote.coverage,
    r.paymentId ? r.quote.amountCents : 0,r.paymentId || '',r.orderId || '',r.paymentLinkId || '',r.checkoutUrl || '',r.paymentStatus,r.delivery,
    r.redemptionStatus,r.redemptionDate || '',r.remainingCents,r.refundedCents,!!r.refundHold,!!r.cancelled,JSON.stringify(r)];
  // Prevent user-supplied names/emails from becoming spreadsheet formulas.
  values = values.map(function(value) { return typeof value === 'string' && /^[=+\-@\t\r\n]/.test(value) ? "'" + value : value; });
  sheet.getRange(index < 0 ? last + 1 : index + 2, 1, 1, values.length).setValues([values]);
  SpreadsheetApp.flush();
  return { saved: true };
}
function constantTimeEqual_(a, b) {
  if (typeof b !== 'string' || a.length !== b.length) return false;
  var diff = 0; for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function giftJson_(data) { return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON); }
