# Gift certificate launch (new-patient home visits only)

## Square setup — must be completed before advertising online checkout

Create two **separate** fixed-price, single-visit payment links. Do not change the normal visit links.

| Payment link name | Price (USD) | Coverage |
| --- | ---: | --- |
| Go Chiro Mobile Gift Certificate — New Patient (Standard Area) | 100.00 | ZIPs assigned to East, West and Central |
| Go Chiro Mobile Gift Certificate — New Patient (Premium Area) | 160.00 | ZIPs assigned to Main Line and West Chester |

Use the practice's existing merchant location. No tipping, shipping, or variable amount; quantity one if configurable. Use checkout custom field **Recipient's service ZIP code** (required where supported). Obtain the buyer's own email through Square checkout for certificate delivery. Do not collect clinical information or request recipient contact details. Configure the payment links for repeat purchases by different buyers, not individual-use invoice links. If an order can contain multiple certificates, verify and reconcile the individual quantities and recipient ZIPs before issuing; preferably disable quantity adjustment. If taxes, convenience fees, or other charges unexpectedly change the displayed total, resolve them before launch.

Description: “One initial chiropractic home visit for a new patient at the selected service ZIP code, Monday–Friday. Includes an initial evaluation, clinically appropriate treatment and personalized recommendations. Certificate emailed after confirmed payment. Call or text 610-494-0412 to redeem and arrange an appointment. Weekend visits or a change of location may require an agreed price difference.”

Confirm each checkout page shows the correct price, item, ZIP field, and buyer email, and that the practice receives the completed transaction including those fields. Do not treat the browser redirect or a buyer screenshot as proof of payment. If the ZIP is missing or the actual ZIP does not match the purchased tier, contact the purchaser rather than issuing a certificate that cannot be honored.

Put the two verified public Square checkout URLs and confirmed base prices in `GIFT_CHECKOUTS` inside `lib/giftCertificates.ts`. Both links must match the current canonical weekday new-patient rates; the page fails closed if either is missing, invalid, stale, a regular visit payment link, or duplicated. If rates change in the future, set both new prices and corresponding checkout links together. Existing paid certificates still cover the original weekday service ZIP as purchased.

The route at `/gift-certificates` is not indexed or linked from marketing surfaces until both configured. Once the URLs have been verified and the ledger is ready, review and deploy the branch. Check the website with a Standard and Premium ZIP, supported and unsupported locations, empty input and mobile layout. Verify both Square pages without placing a real charge. No changes to the existing scheduler are needed for the first release.

## Issuance (manual verification, reusable certificate)

Keep a restricted certificate ledger in the practice's Google Workspace. Fields: certificate code, status, service ZIP, amount paid, purchase date, unique Square payment ID, purchaser email, issued date, scheduled date, redeemed date. No recipient names, address, medical history, card details or intake data in the ledger. Do not publish it or add transaction information to this public repository.

1. Open Square transaction/order and confirm COMPLETED (not pending), gift item, quantity, amount, refund/dispute status, service ZIP and buyer email. Match the ZIP against canonical booking coverage and the amount charged.
2. Check the unique Square payment ID in the private ledger before issuance. If a matching transaction was previously processed, resend its **existing** certificate if appropriate; do not generate another.
3. Generate a unique random certificate identifier only after verifying the payment. For example, on a private practice computer: `node -e "console.log('GCM-'+require('node:crypto').randomBytes(12).toString('hex').toUpperCase())"`.
4. Record code and payment ID, mark Payment verified, and send a certificate by email to the purchaser. Mark Issued once sent. If email fails, retain the existing ledger record and code and retry it.
5. Use the template below as an email, or generate a print-ready HTML certificate with `node scripts/render-gift-certificate.mjs <verified-code> <verified-zip> > /private/location/certificate.html`. Open privately and print to PDF to attach to the buyer's email. Do not issue a certificate for a test or unverified payment. Keep the PDF and purchaser information private.

Subject: Your Go Chiro Mobile Gift Certificate

Thank you for giving someone the gift of better movement. Your gift certificate is ready to share or print.

GO CHIRO MOBILE
GIFT CERTIFICATE
One New Patient Chiropractic Home Visit

Certificate number: [CERTIFICATE CODE]
Service ZIP: [VERIFIED ZIP]

This certificate covers one initial weekday home visit at the service ZIP listed above, including an evaluation, treatment when clinically appropriate and personalized recommendations.

To arrange your visit, call or text 610-494-0412 with this certificate number and service ZIP. Weekend visits or a change of location may require an agreed price difference. No obligation to continue care.

Dr. David DeFries, DC
GoChiroMobile.com

## Redemption

The recipient contacts the practice, not the regular online checkout. Check the code, matching ZIP, Issued status, and payment/refund/dispute status. If valid, use normal availability and travel rules to arrange a weekday new-patient appointment and mark the ledger Scheduled **before** confirming. Do not send the normal patient Square payment link for this prepaid visit. Send the usual secure intake instructions via the practice's existing process. Do not mark redeemed until the covered visit was delivered. If canceled without treatment, follow the applicable practice policy and restore to Issued where appropriate; do not issue a second code. If a location or weekend is requested, quote the agreed difference before booking. Do not automatically subtract the original purchase amount from the current weekday price for the original service ZIP: that purchased weekday visit is covered.

## Next release

If volume justifies it, use Square payment-completed webhooks with verified signatures and server-side order/amount checks, a persistent idempotent issuance ledger, email retries, and an atomic reservation/redemption state machine. The existing scheduler has no prepaid appointment path; a safe automated integration must ensure patient booking confirmation and payment links reflect verified prepaid coverage, not trust a client-supplied code or flag.
