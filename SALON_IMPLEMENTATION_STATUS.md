# Salon registration implementation — NOT READY FOR LAUNCH
The approved hosted design is separate from this branch. This branch is not merged.
## Added
- Pure registration, pricing, approval, validation and confirmation composition rules.
- Injected Calendar transaction persistence with ETag compare-and-swap retries.
- Eight isolated local storage-contract tests passed against a synthetic transport. No live transport tests, full build, or browser registration tests have passed.
## Must resolve before merging
- No actual Google Calendar transport is connected; conditional writes need integration testing.
- No registration API or connected patient form, administrative authentication, abuse controls or email outbox worker.
- No private Calendar block created.
- No email sends.
- Existing intake code issues tokenized links and uses a Sheets authorization ledger. Do not substitute a hardcoded /intake URL. Reuse issueIntakeLink with verified configuration and test token expiry/reissue.
- Clinical time estimate for first visits is provisional 20 minutes from existing group rules, not a new clinician approval.
- Discount snapshot must reconstruct confirmed-at-cutoff status including approval times and cancellations. Current core does not retain approval time; fix before activation.
- Existing cancellations policy is not approved for this salon event.
- Verify privacy settings, vendor agreement coverage and authorized patient-registration data path before storing personal data. Never use the business prospect tracker.
- Design preview currently promises intake email, but delivery is not connected.
## Important contract
Callback retries must have NO external side effects. Send only after persistence through a durable outbox with idempotency/failed-send handling.
