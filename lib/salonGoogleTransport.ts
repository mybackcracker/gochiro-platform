import "next/dist/compiled/server-only";
import { google } from "googleapis";
import { loadServiceAccountKey } from "./googleAuth";
import { SalonCalendarStore } from "./salonCalendarStore.mjs";
import { decodeRoster, encodeRoster } from "./salonRosterEnvelope.mjs";
import { emptyRoster, SALON } from "./salonRules.mjs";

export function salonEnabled() {
  return process.env.GOCHIRO_SALON_ENABLED === "true" &&
    process.env.GOCHIRO_SALON_PRIVACY_REVIEWED === "true" &&
    /^[a-zA-Z0-9_-]{43}$/.test(process.env.GOCHIRO_SALON_ADMIN_TOKEN ?? "");
}

export function getSalonStore() {
  if (!salonEnabled()) throw new Error("Salon registration is disabled.");
  const owner = process.env.GOCHIRO_CALENDAR_OWNER || "contact@mybackcracker.com";
  const calendarId = process.env.GOCHIRO_SALON_CALENDAR_ID || owner;
  const eventId = process.env.GOCHIRO_SALON_EVENT_ID;
  const secret = process.env.GOCHIRO_SALON_ROSTER_KEY ?? "";
  const rosterKey = Buffer.from(secret, "base64url");
  if (!eventId || rosterKey.length !== 32 || rosterKey.toString("base64url") !== secret) {
    throw new Error("Salon reservation storage is not configured.");
  }

  const key = loadServiceAccountKey();
  const auth = new google.auth.JWT({
    email: key.client_email,
    key: key.private_key,
    subject: owner,
    scopes: ["https://www.googleapis.com/auth/calendar"],
  });
  const calendar = google.calendar({ version: "v3", auth });

  function normalize(error: unknown): never {
    const e = error as { response?: { status?: number; data?: { error?: { errors?: Array<{ reason?: string; location?: string; message?: string }> } } }; code?: number };
    const result = new Error("Salon Calendar request failed.") as Error & { status?: number; reason?: string; detail?: string };
    result.status = e.response?.status ?? e.code;
    const reason = e.response?.data?.error?.errors?.[0]?.reason;
    if (reason && /^[a-zA-Z0-9_]+$/.test(reason)) result.reason = reason;
    const item = e.response?.data?.error?.errors?.[0];
    const detail = [item?.location, item?.message].filter(Boolean).join(" ");
    if (/^[a-zA-Z0-9 ._-]{1,100}$/.test(detail)) result.detail = detail;
    throw result;
  }

  const transport = {
    async read(id: string) {
      try {
        const { data } = await calendar.events.get({
          calendarId, eventId: id,
          fields: "etag,summary,status,visibility,attendees,organizer,start,end,extendedProperties",
        });
        if (data.summary !== "Lux and Roses Group Visit" || data.status !== "confirmed" ||
            data.visibility !== "private" || data.attendees?.length ||
            data.organizer?.email !== owner ||
            Date.parse(data.start?.dateTime ?? "") !== Date.parse(SALON.start) ||
            Date.parse(data.end?.dateTime ?? "") !== Date.parse(SALON.end)) {
          throw new Error("The existing reservation does not match this private salon event.");
        }
        return {
          etag: data.etag,
          description: decodeRoster(data.extendedProperties?.private, rosterKey, id),
        };
      } catch (error) {
        return normalize(error);
      }
    },
    async compareAndSwap(id: string, etag: string, description: string) {
      try {
        const properties = encodeRoster(description, rosterKey, id);
        await calendar.events.patch({
          calendarId,
          eventId: id,
          sendUpdates: "none",
          requestBody: {
            summary: "Lux and Roses Group Visit",
            start: { dateTime: SALON.start, timeZone: "America/New_York" },
            end: { dateTime: SALON.end, timeZone: "America/New_York" },
            extendedProperties: {
              // Google Calendar's generated types omit the documented null deletion value.
              private: properties as Record<string, string>,
            },
          },
        }, { headers: { "If-Match": etag }, retry: false });
      } catch (error) {
        normalize(error);
      }
    },
  };
  return new SalonCalendarStore(transport, eventId, emptyRoster);
}
