# Gift certificate and prepaid-visit launch

> The automated purchase section at the end supersedes the initial static-link launch and ordinary manual issuance instructions below. The manual procedure remains useful for verified exception recovery.

## First release: new-patient gifts

| Dedicated Square payment link (USD) | Price | Coverage |
| --- | ---: | --- |
| Go Chiro Mobile Gift Certificate — New Patient (Standard Area) | 100.00 | East, West and Central |
| Go Chiro Mobile Gift Certificate — New Patient (Premium Area) | 160.00 | Main Line and West Chester |

Create separate fixed-price links at the existing practice merchant location. Do not change normal appointment payment links. No tipping, shipping or variable amount. Collect purchaser email and recipient service ZIP (required if supported); no medical information or recipient personal details. Reconcile quantity and amount manually, before issuance. No discounts for new patients.

Payment description: One initial weekday chiropractic home visit at the purchased service ZIP. Includes evaluation, clinically appropriate treatment and personalized recommendations. Certificate emailed after confirmed payment. Redeem online by entering the certificate number and service ZIP; normal booking and intake apply. No additional visit payment due for covered service.

Confirm both Square hosted pages and payment transaction fields without a real charge. Put verified URLs and corresponding prices in `GIFT_CHECKOUTS` in `lib/giftCertificates.ts`. The purchase page and marketing links stay disabled until both payment links are configured and redemption backend is configured. Rate changes must not invalidate already-issued service credits.

## Proposed later offer — not for sale in this release

Two weekday standard-area Maintenance / Wellness visits for $100 ($120 regular total). For an eligible returning patient seen within the past 12 months, routine visits only, 48-hour lead time. One code, one credit per booking. Premium-area visits are excluded from this proposed offer; regular premium maintenance is $100 per visit. A separate price/link and eligibility review are necessary before offering premium or weekend packages. Do not issue package credits or create a Square link until the practice approves the offer.

## Configure private redemption ledger

The practice's restricted Google Workspace spreadsheet holds the original purchase/issuance register. The included Apps Script adds two tabs: Gift Credits and Gift Reservations. The latter counts held, booked or used credits; only manually reconciled released credits become available again. Do not share the sheet or collect patient names, addresses, clinical info or card details. The new ledger tabs store only a hash of the certificate identifier, ZIP, visit type, credit count, status, payment reference, opaque reservation identifier and appointment time.

1. In the practice-owned spreadsheet, create a bound Apps Script; paste `scripts/apps-script/gift-ledger.gs`. Set Script Properties `GIFT_LEDGER_SHEET_ID` to that spreadsheet's ID and `GIFT_LEDGER_SECRET` to a privately generated 32-byte hex secret (lowercase 64 hex characters). Never commit or share this secret. Run `setupGiftLedger` once and verify the two tabs. Do not overwrite existing ledger tabs.
2. Deploy as a web app executing as its practice owner, accessible to Anyone so the website can call it. The script accepts only HMAC-authenticated, timestamp-bounded POSTs and uses LockService to serialize all ledger transactions. Keep its URL private. It never exposes the sheet. Use a separate test deployment and test spreadsheet first.
3. In Vercel, set server-only `GOCHIRO_GIFT_LEDGER_URL` to its deployed /exec URL and `GOCHIRO_GIFT_LEDGER_SECRET` to the same secret. Enable `NEXT_PUBLIC_GOCHIRO_GIFT_REDEMPTION_ENABLED=true` in **preview only** initially; redeploy. Do not enable in production until the full flow is verified against controlled test records. Keep test credits and actual payments separate.
4. Exercise valid and invalid ZIP/code, weekday-only scheduling, exhausted credit, simultaneous duplicate attempts, canceled appointment reconciliation and normal payment/intake. Test with a sandbox or synthetic event in a separate calendar, not a real patient or charge. Verify the patient's email lacks all payment links and the calendar event is marked prepaid. Confirm regular appointment booking and payment links are unchanged.
5. Only then enable production and publish the two new-patient payment links after their seller approval and verification. Do not issue live certificates before this is done.

## Verify purchase and issue manually

1. In Square, check COMPLETED payment, exact gift item, quantity, amount, refund/dispute status, ZIP and buyer email. Match the ZIP to the website's price. Do not accept a redirect or screenshot as payment proof. Resolve wrong/missing ZIP or tier with buyer before issuing. One payment ID may authorize only one code in this release.
2. Check original register and Gift Credits for the payment ID. Never create a second code for the same payment. Run this command privately to generate a random code and a hash (do not send the hash to the buyer):
   ```sh
   node -e "const c=require('node:crypto');const code='GCM-'+c.randomBytes(12).toString('hex').toUpperCase();console.log(code);console.log(c.createHash('sha256').update('gochiro-gift:v1:'+code).digest('hex'))"
   ```
3. In original restricted register record code, verified ZIP, amount, purchase date, payment ID, email and issuance status. In Gift Credits add one row: generated hash, exact five-digit ZIP, `new-patient`, `1`, `ACTIVE`, unique payment ID. Set credits to ACTIVE only after verifying payment. The proposed maintenance offer would use `maintenance`, `2`, only after program approval.
4. Generate a print-ready certificate from `node scripts/render-gift-certificate.mjs <verified-code> <verified-zip>` (optional final argument `maintenance` for the future approved offer). Print privately to PDF, attach to buyer's email; mark Issued in original register. If delivery fails, resend same certificate. No dollar amount on the certificate. Do not store codes in GitHub or in analytics/URL query parameters.

Email: Thanks for giving someone the gift of better movement. Your gift certificate is ready to share or print. To redeem, visit GoChiroMobile.com, select Redeem a Gift Certificate in the scheduler, enter the certificate number and service ZIP, then select an available weekday appointment. No additional payment is due for the covered visit. New-patient intake and normal scheduling policies apply.

## Redemption and exceptions

The server verifies the code, ZIP, covered visit type and weekday, then uses normal scheduling/lead-time checks. It obtains a durable atomic credit hold before writing the calendar. Held credits count against the balance, including when confirmation fails. Once calendar write succeeds, the hold is marked BOOKED and both confirmation screen and emails indicate prepaid. The calendar stores an opaque reservation ID in private event properties (not the code). When the service occurs, mark the reservation USED. Track payment revocation/refund/chargeback promptly: change credit status to VOID if no longer valid, and review reserved appointments directly.

If a booking or confirmation outcome is unclear, never release automatically. Reconcile the reservation ID with the practice calendar and verify the status before setting RELEASED or BOOKED. For cancellation/rescheduling, verify the original appointment has been removed and confirm eligibility for credit restoration under normal practice policy before setting RELEASED. Do not alter the credit count or create a new code. No automatic late-cancellation credit forfeiture or extra fee logic is introduced. For weekend or different ZIP, contact practice and clarify options before rebooking. The initial paid service remains covered despite rate changes.

Refund/dispute handling and cancellation reconciliation remain manual. See the automated issuance and delivery section below. Keep all payment and patient data out of the repository.

## Automatic purchase and delivery (staged, not live)

The two approved dashboard links were created on December 20, 2026 and verified in Square:
- Standard weekday new patient ($100): https://square.link/u/9APr03Dx
- Premium weekday new patient ($160): https://square.link/u/fbHZHaC8

**Do not place those reusable dashboard links on the public purchase page.** They cannot safely bind an individual purchaser's browser session to the resulting payment. The website instead uses Square's Checkout API to create a single-use, identically priced checkout for the purchaser's specific service ZIP. Existing appointment links are unchanged. The two dashboard links remain separate, unpublished fallback links; they are not connected to automatic issuance.

1. The buyer enters the recipient's ZIP. The website calculates the exact weekday new-patient price, creates a one-time Square Checkout order and stores a cryptographically signed, HTTP-only browser cookie for seven days. The order note includes the ZIP; no recipient name, medical information or address is sent to Square. Square collects payment and receipt contact details.
2. Returning from Square, the website retrieves the matching order and associated payment directly through the Orders and Payments APIs. It checks the order and location, COMPLETED payment state, exact USD amount, no tip, and no recorded refund. A redirect or browser-supplied amount is never accepted as payment proof.
3. Once verified, the buyer enters the recipient's name, optionally their own name, and selects delivery to themselves or directly to the recipient. An email address is entered for the chosen destination. The certificate is an HTML email with a printable blue design, service ZIP, unique redemption code, and a button to open the scheduler.
4. The authenticated private ledger creates a single credit and a single durable delivery hold under its script lock, then the website sends via the existing practice Gmail sender. A deterministic HMAC-based certificate identifier and unique Square payment ID prevent double issuance. No names or email addresses are stored in the credit ledger. The new Gift Delivery tab records only Square payment ID, delivery state and update time. No gift code is placed in a URL or logged. If sending or confirming delivery is ambiguous, the record remains SENDING; the practice reconciles it rather than risk duplicate delivery or a second certificate.
5. The recipient redeems through the existing prepaid scheduler flow. Disputes/refunds **after issuance** still require prompt operator reconciliation and voiding; cancellation/restoration is handled under the existing policies. A buyer who loses the checkout browser session or leaves before personalizing must retain the Square receipt and contact the practice for recovery. Do not promise fully unattended exception handling.

### Preview setup before enabling purchases

- Update the dedicated ledger Apps Script with the current script and run `setupGiftLedger` to create the additional Gift Delivery tab. Use a separate sandbox/test spreadsheet and web app deployment first (no actual patients or credits).
- Set preview-only `GOCHIRO_GIFT_LEDGER_URL`, `GOCHIRO_GIFT_LEDGER_SECRET`, `NEXT_PUBLIC_GOCHIRO_GIFT_REDEMPTION_ENABLED=true`, as described above.
- Configure Preview Square sandbox `SQUARE_ENVIRONMENT=sandbox`, `SQUARE_ACCESS_TOKEN` and `SQUARE_LOCATION_ID` with separate sandbox credentials. The API must allow checkout creation, orders retrieval and payments retrieval. Do not copy any tokens into the repository.
- Generate a separate 32-byte lowercase hexadecimal `GOCHIRO_GIFT_PURCHASE_SECRET`. Keep the production value stable and protected; it derives certificate identifiers and signs checkout sessions. Keep preview and production secrets distinct.
- Set `GOCHIRO_GIFT_RETURN_ORIGIN` to the exact HTTPS preview origin, without trailing slash, and `GOCHIRO_GIFT_TEST_EMAIL` to a practice-controlled test inbox. Sandbox sends are restricted to the test inbox, regardless of the address entered in the form. Ensure the existing authorized Gmail service-account sender works in this environment.
- Set `GOCHIRO_GIFT_PURCHASE_ENABLED=true` **only in preview** after those configurations. Sandbox is blocked in production. Check checkout host and redirect parameters in the actual Square sandbox; verify valid and invalid ZIPs, both prices, failed and paid checkout, replay/mismatched orders, altered cookie, recipient and buyer email options, duplicate submits, email rendering, and booking with synthetic test credits. Test that standard bookings and receipts are unaffected. Do not use an actual payment card.
- After end-to-end testing and reconciliation of the refund/dispute handling procedure, set the production merchant credentials, exact production origin, independent production ledger and secret, and enable redemption and purchases deliberately. Until then the public purchase button and marketing links remain hidden. Do not publish the reusable dashboard links.
