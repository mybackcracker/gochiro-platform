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
