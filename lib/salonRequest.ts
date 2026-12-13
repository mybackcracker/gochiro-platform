import "next/dist/compiled/server-only";
import { timingSafeEqual } from "node:crypto";

const responseHeaders = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};

export function salonResponse(value: unknown, status = 200) {
  return Response.json(value, { status, headers: responseHeaders });
}

export async function readSalonRequest(request: Request): Promise<Record<string, unknown> | null> {
  const origin = request.headers.get("origin");
  if (origin !== new URL(request.url).origin ||
      !request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return null;
  }
  if (Number(request.headers.get("content-length")) > 4096 || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let json = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) {
        await reader.cancel();
        return null;
      }
      json += decoder.decode(value, { stream: true });
    }
    const input: unknown = JSON.parse(json + decoder.decode());
    if (input && typeof input === "object" && !Array.isArray(input)) {
      return input as Record<string, unknown>;
    }
  } catch {
    // Report only that the request was invalid.
  }
  return null;
}

export function isSalonClinician(request: Request) {
  const secret = process.env.GOCHIRO_SALON_ADMIN_TOKEN;
  if (!secret || !/^[a-zA-Z0-9_-]{43}$/.test(secret)) return false;
  const expected = Buffer.from("Bearer " + secret);
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  return supplied.length === expected.length && timingSafeEqual(expected, supplied);
}
