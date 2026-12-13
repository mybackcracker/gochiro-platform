import { google } from "googleapis";
import { loadServiceAccountKey } from "@/lib/googleAuth";
import { timingSafeEqual } from "node:crypto";
import { POST as register } from "@/app/api/lux-roses/route";
import { listSalonRegistrations, registerForSalon } from "@/lib/salonRegistration";
import { salonResponse } from "@/lib/salonRequest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const tags = ["first", "returning"] as const;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const secret = process.env.GOCHIRO_SALON_SMOKE_KEY ?? "";
  const supplied = Buffer.from(url.searchParams.get("key") ?? "");
  if (process.env.VERCEL_ENV !== "preview" || secret.length !== 43 || supplied.length !== 43 ||
      !timingSafeEqual(supplied, Buffer.from(secret))) {
    return salonResponse({ error: "Not found." }, 404);
  }

  if (url.searchParams.get("step") === "probe") {
    const key = loadServiceAccountKey();
    const owner = process.env.GOCHIRO_CALENDAR_OWNER || "contact@mybackcracker.com";
    const auth = new google.auth.JWT({ email: key.client_email, key: key.private_key,
      subject: owner, scopes: ["https://www.googleapis.com/auth/calendar"] });
    const api = google.calendar({ version: "v3", auth });
    const calendarId = process.env.GOCHIRO_SALON_CALENDAR_ID || owner;
    const eventId = process.env.GOCHIRO_SALON_EVENT_ID!;
    const identity = { calendarId, eventId };
    const results: unknown[] = [];
    for (const mode of ["patch", "update"] as const) {
      const { data } = await api.events.get(identity);
      if (data.description !== "Temporary synthetic registration test. Free on calendar. No appointment or real attendees." ||
          data.visibility !== "private" || data.transparency !== "transparent" || data.attendees?.length) {
        return salonResponse({ error: "Unexpected test event." }, 409);
      }
      const extendedProperties = { ...data.extendedProperties,
        private: { ...data.extendedProperties?.private, syntheticIntegrationProbe: "confirmed" } };
      const requestBody = mode === "patch" ? { extendedProperties } : { ...data, extendedProperties };
      try {
        const saved = await api.events[mode]({ ...identity, requestBody, sendUpdates: "none" },
          { headers: { "If-Match": data.etag! }, retry: false });
        results.push({ mode, status: saved.status, saved: saved.data.extendedProperties?.private?.syntheticIntegrationProbe === "confirmed" });
      } catch (error) {
        const e = error as { response?: { status?: number; data?: { error?: { message?: string; errors?: Array<{ reason?: string; message?: string; location?: string }> } } } };
        const detail = e.response?.data?.error;
        results.push({ mode, status: e.response?.status, message: detail?.message,
          errors: detail?.errors?.map(({ reason, message, location }) => ({ reason, message, location })) });
      }
    }
    return salonResponse(results);
  }

  if (url.searchParams.get("step") === "inspect") {
    try {
      const rows = await listSalonRegistrations();
      return salonResponse(tags.map(kind => {
        const row = rows.find(item => item.requestId === "synthetic-lux-egabatqy-" + kind);
        return { kind, status: row?.status ?? "missing", fee: row?.fee,
          jobs: row?.mail?.map(({ recipient, status }) => ({ recipient, status })) ?? [] };
      }));
    } catch {
      return salonResponse({ error: "Calendar roster read failed." }, 503);
    }
  }

  const step = url.searchParams.get("step");
  if (!tags.some(kind => kind === step)) return salonResponse({ error: "Invalid test step." }, 400);
  const requestHeaders = {
    origin: url.origin,
    "content-type": "application/json",
    "x-vercel-forwarded-for": "192.0.2.1",
  };
  const testRegistration = new Request(new URL("/api/lux-roses", url.origin), {
    method: "POST",
    headers: requestHeaders,
    body: JSON.stringify({
      requestId: "synthetic-lux-egabatqy-" + step,
      name: "SYNTHETIC TEST " + step,
      email: "contact+lux-test-egabatqy-" + step + "@mybackcracker.com",
      phone: "202-555-0100",
      kind: step,
      quotedFee: step === "first" ? 60 : 50,
    }),
  });
  if (url.searchParams.get("diagnose") === "1") {
    try {
      const input = await testRegistration.json();
      const result = await registerForSalon(input, "192.0.2.1", input.quotedFee);
      return salonResponse({ status: result.status, fee: result.fee });
    } catch (error) {
      const e = error as { message?: string; status?: number; reason?: string; detail?: string };
      return salonResponse({ message: e.message, status: e.status, reason: e.reason, detail: e.detail }, 503);
    }
  }
  return register(testRegistration);
}
