import { isIP } from "node:net";
import { after } from "next/server";
import { salonEnabled } from "@/lib/salonGoogleTransport";
import { deliverSalonEmails } from "@/lib/salonEmail";
import { registerForSalon } from "@/lib/salonRegistration";
import { readSalonRequest, salonResponse } from "@/lib/salonRequest";
import { SalonRuleError } from "@/lib/salonRules.mjs";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!salonEnabled()) return salonResponse({ error: "Online registration is unavailable." }, 503);
  const input = await readSalonRequest(request);
  if (!input) return salonResponse({ error: "Check your registration details." }, 400);

  const clientAddress = request.headers.get("x-vercel-forwarded-for")?.trim() ??
    (process.env.NODE_ENV === "development" ? "127.0.0.1" : "");
  if (!isIP(clientAddress)) return salonResponse({ error: "Please contact us to register." }, 503);

  try {
    const result = await registerForSalon(input, clientAddress, input.quotedFee);
    after(async () => {
      try {
        await deliverSalonEmails(result.requestId);
      } catch {
        console.error("Salon email delivery requires review.");
      }
    });
    return salonResponse({ status: result.status, fee: result.fee, late: result.late });
  } catch (error) {
    if (error instanceof SalonRuleError) return salonResponse({ error: error.message }, 400);
    console.error("Salon registration could not be saved.");
    return salonResponse({ error: "We couldn't complete the request. Please try again with the same details." }, 503);
  }
}
