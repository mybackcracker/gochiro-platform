import type { GiftRecord } from "./model";
import { GIFT_TERMS, regionLabel } from "./catalog";

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
export function certificateHtml(record: GiftRecord, sample = false) {
  const e = escapeHtml;
  const used = record.redemptionStatus !== "unused";
  const title = used ? `Remaining gift credit: $${(record.remainingCents / 100).toFixed(2)}` : record.quote.visitLabel;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Go Chiro Mobile Gift Certificate</title>
  <style>body{margin:0;padding:24px;background:#eaf3fa;color:#142a3c;font-family:Arial,sans-serif}main{max-width:760px;margin:auto;background:white;border:1px solid #b8ddf2;border-radius:18px;padding:42px;box-sizing:border-box}header{border-bottom:2px solid #b8ddf2;padding-bottom:20px;letter-spacing:.12em;font-weight:bold}h1{font-size:42px;line-height:1.12;margin:28px 0 12px}h2{font-size:23px}p{line-height:1.6}.eyebrow{font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#175f95}.box{background:#eaf3fa;padding:20px;border-radius:10px;margin:24px 0}.code{font-family:monospace;font-size:21px;word-break:break-word}.terms{font-size:11px;color:#455c6d}footer{border-top:1px solid #d6e1e9;margin-top:24px;padding-top:20px}a{color:#175f95}@media(max-width:500px){body{padding:12px}main{padding:24px}h1{font-size:34px}}@media print{body{background:white;padding:0}main{border:1px solid #b8ddf2;border-radius:0;max-width:none;box-shadow:none;break-inside:avoid}.print-help{display:none}@page{size:letter;margin:.55in}}</style></head><body><main>
  <header>GO CHIRO MOBILE</header><p class="eyebrow">${sample ? "SAMPLE — NOT VALID FOR REDEMPTION · PROPOSED TERMS" : "A gift of care, brought home"}</p>
  <h1>A house call.<br>A thoughtful gift.</h1><p>${record.recipientName ? `For <strong>${e(record.recipientName)}</strong>` : "For someone special"}</p>
  <div class="box"><h2>${e(title)}</h2><p>${e(regionLabel(record.quote.region))} · ${e(record.quote.coverage)}<br>Recipient ZIP: ${e(record.quote.zip)}</p><p>Original paid value: $${(record.quote.amountCents / 100).toFixed(2)}</p></div>
  <p>Certificate number<br><strong class="code">${sample ? "SAMPLE-NOT-VALID" : e(record.certificateNumber)}</strong></p>
  <p>Call or text <strong>610-494-0412</strong> with your certificate number to arrange your visit. Please do not purchase the visit again through the ordinary scheduler.</p>
  <p>No expiration. No certificate fees. Weekday appointments only.</p>
  <div class="terms">${(record.terms || GIFT_TERMS).map(t => `<p>${e(t)}</p>`).join("")}<p>Terms: ${e(record.quote.policyVersion)}</p></div>
  <footer><strong>GoChiroMobile.com</strong> · 610-494-0412</footer></main><p class="print-help" style="text-align:center">Print this page or use your browser’s Print → Save as PDF.</p></body></html>`;
}
