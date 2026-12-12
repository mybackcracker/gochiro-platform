import { after } from "next/server";
import { deliverSalonEmails, reconcileSalonEmail } from "@/lib/salonEmail";
import { salonEnabled } from "@/lib/salonGoogleTransport";
import { decideSalonRegistration, listSalonRegistrations } from "@/lib/salonRegistration";
import { isSalonClinician, readSalonRequest, salonResponse } from "@/lib/salonRequest";
import { SalonRuleError } from "@/lib/salonRules.mjs";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!salonEnabled() || !isSalonClinician(request)) return salonResponse({ error: "Unavailable." }, 404);
  try {
    const rows = await listSalonRegistrations();
    return salonResponse({ rows });
  } catch {
    return salonResponse({ error: "The roster could not be loaded." }, 503);
  }
}

export async function POST(request: Request) {
  if (!salonEnabled() || !isSalonClinician(request)) return salonResponse({ error: "Unavailable." }, 404);
  const input = await readSalonRequest(request);
  if (!input || typeof input.requestId !== "string" ||
      !/^[a-zA-Z0-9_-]{16,100}$/.test(input.requestId)) {
    return salonResponse({ error: "Choose a registration." }, 400);
  }
  const { requestId, action, jobId } = input;
  try {
    if (action === "approve" || action === "decline" || action === "cancel") {
      const minutes = typeof input.minutes === "number" ? input.minutes : undefined;
      await decideSalonRegistration(requestId, action, minutes);
    } else if ((action === "mark-sent" || action === "retry-unsent") && typeof jobId === "string") {
      await reconcileSalonEmail(requestId, jobId, action);
    } else if (action !== "deliver-queued") {
      return salonResponse({ error: "Choose a valid action." }, 400);
    }
    after(async () => {
      try {
        await deliverSalonEmails(requestId);
      } catch {
        console.error("Salon email delivery requires review.");
      }
    });
    return salonResponse({ accepted: true });
  } catch (error) {
    if (error instanceof SalonRuleError) return salonResponse({ error: error.message }, 409);
    return salonResponse({ error: "The registration could not be updated." }, 503);
  }
}
