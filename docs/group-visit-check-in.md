# Daily Group Visit Check-In

There is one reusable /group-check-in URL. The guest enters first and last name, with Eastern visit date and check-in time determined by the server. After an acknowledged write, the confirmation points new patients to the existing /intake form. Neither the form nor its confirmation reads the roster, echoes names, or uses analytics. It does not mark intake as complete or book an appointment.

## Enable only after the private write path is verified

- Keep the dedicated Google Sheets workbook restricted to the practice owner and the verified website service account. Do not use the patient database, link sharing, public publishing, or shared preview credentials.
- The exact tab name is Daily Roster. Its first row is Visit date (Eastern), Check-in time (Eastern), First name, Last name. The provider can use the Visit date filter from the private workbook.
- In an isolated preview, set GOCHIRO_GROUP_CHECKIN_SHEET_ID to a separate dummy-only worksheet, share it only with the verified staging service account, and enable GOCHIRO_GROUP_CHECKIN_ENABLED=true. The Google Sheets API must be enabled for the credential project. No delegated mailbox or Drive scope is used.
- Open the preview on a signed-out phone. Check in with a dummy name, confirm exactly one row and the Eastern date, confirm the intake link renders without signing in, and check that a second visitor cannot see the first visitor’s name. No real intake submission. Review the practice’s patient-data hosting, logging, and access arrangements before enabling live collection.
- Once verified, configure the separate production workbook and flag, publish the stable QR, and mention it on Forms without exposing a roster. Set a route-specific abuse limit with the hosting provider if available. Rollback: unset GOCHIRO_GROUP_CHECKIN_ENABLED and redeploy; existing rows are not modified.
