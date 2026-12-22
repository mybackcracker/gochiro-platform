// Local presentation helper only; does not verify payment, create a code, or redeem a gift.
// Run after the practice has verified a payment and recorded the code in the restricted ledger.
const [code, zip, packageType = "new-patient"] = process.argv.slice(2);
if (!/^GCM-[0-9A-F]{24}$/.test(code ?? "") || !/^\d{5}$/.test(zip ?? "") || !["new-patient", "maintenance"].includes(packageType)) {
  console.error("Usage: node scripts/render-gift-certificate.mjs <verified GCM- code> <verified ZIP> [new-patient|maintenance]");
  process.exit(1);
}
const maintenance = packageType === "maintenance";
const title = maintenance ? "Two Maintenance / Wellness Home Visits" : "New Patient Chiropractic Home Visit";
const lead = maintenance ? "Two routine weekday wellness visits for an eligible returning patient." : "Give the gift of better movement. One initial home visit including an evaluation, chiropractic treatment when clinically appropriate, and personalized recommendations.";
const terms = maintenance ? "Covers two weekday maintenance / wellness visits at the standard-area ZIP listed above. For eligible returning patients seen within the last 12 months. 48-hour advance notice required. Keep this certificate for both visits." : "Covers one weekday initial visit at the service ZIP listed above. For weekends or a change of location, contact the practice about options. No obligation to continue care.";
process.stdout.write(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Go Chiro Mobile Gift Certificate</title>
<style>
@page { size: letter landscape; margin: .4in; }
*{box-sizing:border-box}body{margin:0;padding:24px;background:#eaf3fa;color:#142a3c;font-family:Arial,sans-serif}
main{background:white;border:3px solid #175f95;outline:1px solid #175f95;outline-offset:7px;max-width:900px;margin:12px auto;padding:38px;text-align:center}
.brand{font-size:16px;font-weight:700;letter-spacing:3px;color:#175f95;text-transform:uppercase}
h1{margin:18px 0 8px;font-size:46px;letter-spacing:-1px}h2{font-size:25px;margin:0 0 16px}
.lead{font-size:17px;line-height:1.5;max-width:680px;margin:0 auto 22px}
.details{background:#eaf3fa;padding:16px 10px;margin:0 auto 22px;max-width:620px;border-radius:6px}
.details b{display:block;overflow-wrap:anywhere;font-size:22px;margin:8px 0;letter-spacing:.5px}
.redeem{font-size:18px;font-weight:bold;color:#175f95}.terms{font-size:13px;line-height:1.5;margin:14px auto;max-width:660px}
.footer{font-size:14px;line-height:1.6;border-top:1px solid #d6e1e9;padding-top:16px}
@media(max-width:520px){body{padding:14px}main{padding:20px 12px}h1{font-size:32px}h2{font-size:20px}.details b{font-size:16px}}
@media print{body{background:white;padding:0}main{margin:10px;max-width:none;print-color-adjust:exact;-webkit-print-color-adjust:exact}}
</style></head><body><main>
<p class="brand">Go Chiro Mobile</p>
<h1>Gift Certificate</h1><h2>${title}</h2>
<p class="lead">${lead}</p>
<div class="details">Certificate number<b>${code}</b>Service ZIP: <strong>${zip}</strong></div>
<p class="redeem">Redeem online at <a href="https://www.gochiromobile.com/book?start=gift">GoChiroMobile.com</a>.</p>
<p class="terms">${terms}</p>
<div class="footer"><strong>Dr. David DeFries, DC</strong><br>Third-generation chiropractor · Practicing since 2003<br>GoChiroMobile.com</div>
</main></body></html>`);
