# Booking migration

## December 23 event

The public Go Chiro Mobile page links to a Workspace-owned Google Form. The form collects the registration directly and an installed Apps Script trigger saves the roster to a private Workspace Sheet. The script verifies the private, existing Calendar reservation during installation and leaves it in place. The first-time confirmation includes the current intake link. There are no analytics, payments, or clinical questions in the signup form.

Add `lux/Signup.gs` and `lux/Rules.gs` to a standalone Apps Script project owned by the practice. Use a synthetic calendar event and practice-controlled test aliases first. Set script properties `LUX_CALENDAR_ID` and `LUX_EVENT_ICAL_UID`. Run `installLuxRoses` as the authorized owner. It creates an unpublished Form, a private roster Sheet, and its triggers. Confirm the form and roster sharing settings, then publish the synthetic form. Test first-time and returning confirmations, verify which one includes the intake link, and confirm the five-person rule with synthetic entries. Verify late requests and clinician approval by entering `approve` in the corresponding roster Action cell. Verify the trigger run and the inbox, and reconcile any Email status of `review` before entering `retry`. Restrict roster editing to authorized practice staff. Run a new installation with the real reservation in a fresh script project after synthetic acceptance. Once the form is published and verified, link the existing /lux-roses.html page directly to its responder URL.

## Regular scheduler

Keep the public website and its existing booking link. Move the current Next.js booking app to a Google Cloud Run project with coverage confirmed under the Google Cloud BAA. Move both the booking UI and API so patient data posts directly to the new host. Keep configuration in Secret Manager, restrict deployment access, and keep patient identifiers out of metrics, analytics, and logs.

Use a synthetic Calendar and approved test mailbox. Verify new, returning, and group bookings, conflicts and duplicate submissions, confirmation delivery, intake handoff, pricing and Square checkout. Check any address and payment data sent to other services. Validate the Lux and Roses route's ingress and background email behavior if it is ever deployed on Cloud Run. Switch the public booking link only after staging passes, then disable the old Vercel booking submission endpoint. Keep an approved alternate booking channel available for rollback. Confirm handling of historical booking records with the practice privacy lead.
