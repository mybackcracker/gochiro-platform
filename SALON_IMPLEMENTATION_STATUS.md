# Lux and Roses registration

The approved design-only deployment is separate. This feature remains gated while the real integrations are verified. The production scheduler is on its regular `/book` route.

## Registration behavior

- The unlisted `/lux-roses` page has no navigation or sitemap entry and requests no indexing. The public form takes only name, email, phone and visit type. There is one shared 6:30 p.m. Eastern start on December 23, 2026.
- First-time and returning advance bookings confirm immediately when there is room. Advance bookings use the existing group-visit allowances of 20 minutes for a first visit and 10 minutes for a return visit. Late requests stay pending until the clinician approves them and enters planned minutes. Time and the six-person cap are enforced on the same Calendar write as each booking or approval.
- The December 21 deadline uses 6:30 p.m. Eastern. The returning rate is locked against registrations confirmed by then, including first-time participants confirmed by then. Pending requests do not reserve a place. Withdrawals after the deadline cannot raise a locked price. A page with an earlier quote must refresh before a higher fee can apply.
- The clinician roster at `/lux-roses/clinician` requires a separate configured high-entropy code. Registration details are stored only as an encrypted roster in private extended properties on the already-reserved Calendar event. The app does not create events, change the block time, or add guests. The roster and both APIs use private/no-store response handling for participant data.
- Registration and email jobs are saved together before Gmail is called. Patient and practice messages are separate. A receipt identifies pending versus confirmed status, and approved first-time visits use the scheduler’s tokenized intake issuer. The practice message directs the clinician to the roster. Email issues appear on the roster and have no effect on whether the registration was saved.
- Gmail delivery can be ambiguous. Use the message ID search shown in the clinician roster before replaying a reviewed send. A retry can reuse the same unexpired intake authorization; an expired or consumed authorization requires staff follow-up through the verified intake workflow. No raw intake token is stored in Calendar or Sheets.
- Payment is cash or Venmo at the visit. Neither the registration flow nor its receipt adds a cancellation fee or exposes the calendar end time. The event and roster routes do not initialize site analytics on direct entry.

## Configuration and verification

Keep these settings scoped to their intended environment. Never commit IDs, access codes, keys or patient data.

| Setting | Purpose |
| --- | --- |
| `GOCHIRO_SALON_ENABLED` and `GOCHIRO_SALON_PRIVACY_REVIEWED` | Both must be `true` to accept registrations. The privacy review covers the allowed Google Calendar, Gmail, Apps Script, Sheets and hosting data paths and the event roster retention plan. |
| `GOCHIRO_SALON_EVENT_ID` | ID of the matching existing private reservation on the configured salon calendar. The production reservation was found on the practice calendar, with no additional reservation needed. |
| `GOCHIRO_SALON_CALENDAR_ID` | Optional calendar override. Defaults to the delegated calendar owner. |
| `GOCHIRO_SALON_ROSTER_KEY` | Stable random 32-byte base64url encryption key. Keep a recovery copy in the practice’s secrets manager. |
| `GOCHIRO_SALON_ADMIN_TOKEN` | Independent random 32-byte base64url roster code. Give it only to authorized clinicians. |
| `GOCHIRO_SALON_INTAKE_VERIFIED` | Separate first-time registration gate. Requires the scheduler’s existing intake enable flag, HTTPS intake URL and ledger configuration. |

Use an isolated Preview with a synthetic Google calendar, delegated sender and test mailbox, and an intake staging deployment. For synthetic testing the matching reservation must already exist on the isolated calendar. The production booking, sender and intake settings must be excluded from that test. Check immediate first-time and returning advance confirmations, late approval, a withdrawal, concurrent capacity attempts, duplicate submits, and both patient and practice delivery and failure recovery. Exercise intake with an invented patient, check successful single-use consumption, expiry and the staff reissue process. Check the mobile flow and verify no roster information is available without authorization. Only then consider enabling the production settings; the Vercel project’s configured variables currently do not include an intake ledger or URL. The separate intake repository documents its own outstanding production verification steps.

Run `npm run lint`, `npm run build` and `npm test`. The nine salon rules, concurrency and envelope tests can also run without installed dependencies using `node --test tests/salon*.test.mjs`. Local synthetic success does not establish a working Google integration.
