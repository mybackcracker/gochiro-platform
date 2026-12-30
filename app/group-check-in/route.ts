import { google } from "googleapis";
import { loadServiceAccountKey } from "@/lib/googleAuth";
import { acceptGroupCheckIn, checkInPage } from "@/lib/groupCheckIn";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function rosterId(): string | undefined {
  const id = process.env.GOCHIRO_GROUP_CHECKIN_SHEET_ID;
  return process.env.GOCHIRO_GROUP_CHECKIN_ENABLED === "true" &&
    id && /^[A-Za-z0-9_-]{20,}$/.test(id) ? id : undefined;
}

async function appendCheckIn(spreadsheetId: string, row: string[]) {
  const { client_email, private_key } = loadServiceAccountKey();
  // Direct access to the dedicated roster only; no mailbox impersonation.
  const auth = new google.auth.JWT({
    email: client_email, key: private_key, scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  const sheet = google.sheets({ version: "v4", auth });
  const result = await sheet.spreadsheets.values.append({
    spreadsheetId,
    range: "'Daily Roster'!A:D",
    valueInputOption: "RAW",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: [row] },
  }, { timeout: 8000, retry: false });
  if (result.data.updates?.updatedRows !== 1) throw new Error("Check-in write not confirmed");
}

export function GET(request: Request): Response {
  const now = new Date();
  if (!rosterId()) return checkInPage("offline", now, 503);
  const complete = new URL(request.url).searchParams.get("checked-in") === "1";
  return checkInPage(complete ? "complete" : "form", now);
}

export function POST(request: Request): Promise<Response> {
  const id = rosterId();
  return acceptGroupCheckIn(request, new Date(), Boolean(id), async row => {
    if (!id) throw new Error("Check-in is disabled");
    await appendCheckIn(id, row);
  });
}
