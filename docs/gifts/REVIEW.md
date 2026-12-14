# Holiday gift certificates — development review

Status: implemented in an isolated development branch; **not approved for launch**. Checkout defaults to closed. No real gift checkout links, payments, certificates, delivery emails, refunds, or registry deployments have been created by this work.

## Scope and confirmed policy

- Gift certificates only. Weekday redemption only, confirmed by the owner December 14, 2026.
- Region, ZIP, weekday prices, and visit labels import `lib/gochiro.ts`. No copied ZIP configuration.
- New patient, maintenance/wellness, priority, priority upgraded, and eligible existing-patient Care Plan visits. No groups, accidents, work injuries, or weekend certificates.
- Existing scheduler, ordinary payment links, calendar, intake, navigation, and homepage are untouched.
- Earlier `proposal/christmas-gift-visits` prototype was reviewed. Its group-gift scope and manual certificate issuance do not match this handoff; this branch does not merge its changes to the shared Square helper.

## Review URLs

- `/gift`: ZIP-based mobile purchase form. Review all 25 region/visit combinations.
- `/api/gifts/sample`: attractive printable sample, explicitly invalid for redemption; disabled on production.
- `/gift/manage`: private lookup/redemption screen, requiring the server-configured access key. Do not put that key in a URL or this document.
- `/gift/thanks`: acknowledgment only. This page never creates or approves a certificate.

## Terms awaiting final approval

The owner authorized preparation of these proposed terms, not final publication: no expiration or certificate fees; transfers after region/eligibility verification; full purchased weekday visit protected from later price increases while unused; unused certificate refunded to original payment method; residual value preserved for a lower-priced eligible visit. Exact wording is in `lib/gifts/catalog.ts` and on the form. Terms are copied into the purchase record to preserve the purchased version.

The certificate carries both the purchased service and its paid dollar value. After partial redemption it displays the remaining dollar credit, rather than promising another whole visit. A same-region transfer is supported in the manager; other regions or visit changes require an individual quote. Appointments are arranged directly, without another scheduler payment. Treatment remains subject to evaluation/eligibility.

## Payment-link design

Square Checkout API links are single-use; create a dedicated link for each purchase, not a reusable API link for a region. The registry stores each actual payment-link ID, checkout URL, order ID, frozen price, and scope. A stable purchase attempt and Square idempotency key prevent duplicate link creation on retries. Never reuse or change ordinary appointment links. `configuration.csv` is the 25-product configuration; blank link fields deliberately mean **not created**, not verified links.

Before opening checkout, run the authenticated `inventory` operation (see below), review any existing gift-specific links/items and merchant location, and set `GIFTS_MERCHANT_REVIEWED=true` only after verification. Existing unused per-purchase gift links are reused by purchase ID; unrelated older links are not silently assigned to a new buyer. The new order explicitly uses the configured location, exact price, gift-only item name, quantity one, and disables tipping, coupons, and loyalty discounts.

## Delivery choice

Square native eGift Cards support dollar balances and delivery/redemption, but do not by themselves establish this program's region, weekday-only visit entitlement, or later-price protection. The prepared custom workflow keeps Square as payment processor and uses a separate registry for entitlements. It sends a branded certificate HTML email through the existing `lib/gmail.ts` sender and an authenticated printable HTML link. The browser can print/save as PDF. **No PDF attachment is generated.** Native eGift Cards were researched; merchant activation/settings could not be inspected.

Certificates are issued only after signed webhook verification AND a fresh Square GetPayment check of completed status, amount/currency, order, and location. Ordinary payments are ignored. Retries reuse the same certificate record. The success URL proves nothing.

Email delivery uses an atomic claim. An uncertain email outcome is marked `review` rather than automatically resent; a process interruption can leave `sending`. After checking the sending mailbox, staff can explicitly retry `review` or a stale `sending` record. A resend uses the same certificate. Monitor sending/review rows and pending purchases; do not promise delivery is operational until the real integration is verified.

## Registry deployment required

The preferred prepared backend is a dedicated private Google Sheet with a new standalone Apps Script project. This avoids changes to scheduling/intake scripts. **It has not been deployed.** No connected tool in this session can create/deploy/authenticate that Apps Script project.

1. Create a new standalone Apps Script project under the practice's Google Workspace account. Add `scripts/gift-registry/Code.gs` and `appsscript.json`.
2. Set Script Property `GIFTS_REGISTRY_SECRET` to a new random secret of at least 32 characters; configure the same secret directly in Vercel. Do not paste secrets into chat.
3. Run `initializeGiftRegistry` once. It creates the private gift-only sheet and stores `GIFTS_SPREADSHEET_ID` in Script Properties. Leave sharing restricted to authorized practice staff.
4. Deploy the script as a web app, execute as the deploying owner. The endpoint is publicly reachable but every request requires a timestamped HMAC signature; unauthorized requests return no data. Store its `/exec` URL as `GIFTS_REGISTRY_URL`.
5. Test with synthetic records in a separate development sheet/project before production use. Review the readable columns, access list, atomic CAS behavior, and sheet backups. Do not edit the canonical Record JSON or version cells by hand.

The script holds a ScriptLock around registry reads and compare-and-swap writes, enforces unique purchase/order/payment/certificate identifiers, and escapes formula-leading user text. Each record has a version, transaction history, payment/refund status, balance, delivery status, and redemption status/date. The spreadsheet is not a clinical chart.

## Environment settings

Existing `SQUARE_ACCESS_TOKEN`, `SQUARE_LOCATION_ID`, `SQUARE_ENVIRONMENT` and Google Workspace email configuration are reused without modifying the shared helper. Only exact uppercase Square variables are accepted. Lowercase similarly named Vercel variables were observed and are not used.

New server-only settings:

| Variable | Purpose |
| --- | --- |
| GIFTS_SITE_URL | Exact HTTPS site origin for gift links; preview origin in development |
| GIFTS_REGISTRY_URL | Dedicated Apps Script `/exec` endpoint |
| GIFTS_REGISTRY_SECRET | New HMAC secret, at least 32 characters |
| GIFTS_CERTIFICATE_SECRET | Independent secret, at least 32 characters; preserve for outstanding certificates |
| GIFTS_ADMIN_TOKEN | Independent access key, at least 32 characters, for authorized staff |
| GIFTS_SQUARE_WEBHOOK_URL | Exact registered webhook URL, including `/api/gifts/webhook` |
| GIFTS_SQUARE_WEBHOOK_SIGNATURE_KEY | Signature key from that Square webhook subscription |
| GIFTS_POLICY_APPROVED | `true` only after final owner approval of terms |
| GIFTS_MERCHANT_REVIEWED | `true` only after merchant/location/link inventory verification |
| GIFTS_CHECKOUT_ENABLED | Keep absent/false until the complete integration is verified and launch approved |

Preview code refuses production Square checkout. Use a sandbox location/token and a separate development registry for any future synthetic integration verification. No test charges are authorized by this handoff.

Square webhook subscriptions: `payment.created`, `payment.updated`, `refund.created`, `refund.updated`, `dispute.created`, `dispute.state.updated`. Register exact URLs and matching environment. Refund events immediately hold the certificate; completed refunds reconcile balance. Partial refunds and disputes require explicit owner review. Before a refund through Square, place the certificate on hold in the manager. A full refund cannot be redeemed.

## Administration and recovery

`POST /api/gifts/admin`, JSON, `Authorization: Bearer <GIFTS_ADMIN_TOKEN>`; no key in query strings:

- `{"action":"inventory"}`: current merchant gift-link inventory and product configuration, read only.
- `{"action":"lookup","certificateNumber":"GCM-..."}`: refresh known payment status from Square and return the private record.
- `{"action":"redeem","certificateNumber":"GCM-...","expectedVersion":2,"operationId":"a fresh UUID","amountCents":10000,"serviceDelivered":true}`: only after actual service and weekday/eligibility checks. Version and operation ID prevent replay/double-spend; partial value remains.
- `{"action":"transfer","certificateNumber":"GCM-...","recipientName":"Name","zip":"19014","eligibilityConfirmed":true}`: only same-region transfer after checking eligibility.
- `{"action":"hold-refund","certificateNumber":"GCM-..."}`: hold before processing a refund in Square. No refund API call occurs here.
- `{"action":"clear-hold","certificateNumber":"GCM-...","reviewConfirmed":true}`: owner-only resolution after reviewing the Square refund/dispute and remaining value. Full-refunded/no-balance certificates cannot be released. This action is intentionally API-only, not a one-click release in the manager.
- `{"action":"retry-delivery","certificateNumber":"GCM-...","mailboxChecked":true}`: explicit recovery after checking the sending mailbox for a failed/ambiguous send.

If a payment webhook was missed before a payment ID was recorded, reconcile the order's actual payment ID using Square and the registry service; do not mark paid by hand. Monitor Square webhook retries and the registry. No cron, marketing send, or automated business briefing is installed.

Printable certificates use a high-entropy HMAC bearer link; no third-party assets/analytics load on the standalone certificate response. Responses are private/no-store, no-referrer, noindex and have a restrictive content security policy. Treat printable links as sensitive, do not add them to analytics, and redact query strings from any new access-log exports.

## Verification and limits

Local dependency installation was blocked by the environment's npm network policy. Eleven gift workflow tests and three Apps Script registry tests pass using dependency-free Node 24. They cover pricing, validation, Square request construction, duplicate issuance, payment verification, signature rejection, refunds, double-redemption, HTML escaping, atomic registry writes, and spreadsheet formula escaping. Nine focused existing booking/ZIP/weekend contract tests also pass locally. The full suite was attempted in Vercel: TypeScript test compilation passed, but two pre-existing Forms/navigation and SEO-navigation assertions fail against unchanged main-branch header code. Those unrelated files are deliberately untouched. A focused remote test/build is used to verify this change; see final task report for its actual result.

Not verified: live merchant access/inventory, production gift links, deployed registry, registered webhook, and real email delivery. Vercel confirms Square environment-variable names exist, but sensitive values are not readable through the connected API. No credentials were copied or printed. These are genuine connection/configuration blockers, not completed work.

## Evidence used

- Square API payment links are single use and differ from Dashboard links: https://developer.squareup.com/docs/checkout-api/common-pitfalls
- Payment verification: https://developer.squareup.com/reference/square/payments-api/get-payment
- Signature URL + raw-body HMAC and constant-time comparison: https://developer.squareup.com/docs/webhooks/step3validate
- Native eGift delivery and dollar-value behavior: https://api.squareup.com/help/us/en/article/6355-send-an-egift-card
- Atomic Apps Script locking: https://developers.google.com/apps-script/reference/lock/lock-service
- Federal gift-certificate fee/expiration framework: https://www.consumerfinance.gov/rules-policy/regulations/1005/20/
- Pennsylvania qualified gift certificates: https://www.legis.state.pa.us/WU01/LI/LI/US/HTM/2006/0/0138..HTM

No-expiration/no-fee terms are the proposed program design. These sources do not establish that all other proposed refund, transfer, unused-value, tax/accounting or healthcare billing terms have received a complete legal review.
