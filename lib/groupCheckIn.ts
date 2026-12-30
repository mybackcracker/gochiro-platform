import { BUSINESS_TIME_ZONE, dateStringInTimeZone } from "./timezone";

export const CHECK_IN_PATH = "/group-check-in";
export const CHECK_IN_LIMIT = 2048;
export const ROSTER_COLUMNS = ["Visit date (Eastern)", "Check-in time (Eastern)", "First name", "Last name"];
const time = new Intl.DateTimeFormat("en-US", {
  timeZone: BUSINESS_TIME_ZONE, hour: "numeric", minute: "2-digit", timeZoneName: "short",
});
const date = new Intl.DateTimeFormat("en-US", {
  timeZone: BUSINESS_TIME_ZONE, weekday: "long", month: "long", day: "numeric", year: "numeric",
});

function name(input: string | null): string | null {
  const value = input?.normalize("NFC").trim().replace(/[ \t]+/g, " ");
  return value && value.length <= 80 &&
    /^\p{L}[\p{L}\p{M} .'\u2019\u2010\u2011-]*$/u.test(value) ? value : null;
}

export function rosterRecord(body: URLSearchParams, now: Date): string[] | null {
  if (body.get("website") || body.getAll("firstName").length !== 1 ||
      body.getAll("lastName").length !== 1) return null;
  const first = name(body.get("firstName"));
  const last = name(body.get("lastName"));
  return first && last ? [dateStringInTimeZone(now), time.format(now), first, last] : null;
}

const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};
const css = "body{margin:0;background:#fffdf8;color:#172842;font:1rem system-ui,sans-serif}main{max-width:30rem;margin:0 auto;padding:2rem 1.25rem}h1{font-size:2rem;line-height:1.2}label{display:block;font-weight:650;margin-top:1.15rem}input,button,.button{box-sizing:border-box;width:100%;font:inherit;padding:.8rem;border-radius:.5rem}input{border:1px solid #6c7b88;margin-top:.35rem}button,.button{display:block;text-align:center;background:#172842;color:#fff;border:0;margin-top:1.35rem;font-weight:700;text-decoration:none}a{color:#172842}.error{color:#902b1a}.trap{position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden}";
export function checkInPage(state: "form" | "complete" | "invalid" | "offline" | "uncertain", now: Date, status = 200): Response {
  let content: string;
  if (state === "complete") {
    content = '<h1>You’re checked in</h1><p>If you’re a new patient and haven’t completed your intake yet, complete it below. Returning patients are all set.</p><a class="button" href="/intake">Complete New Patient Intake</a>';
  } else if (state === "offline") {
    content = '<h1>Check in with your provider</h1><p>Online check-in isn’t available right now. Please let your provider know you’ve arrived.</p><p><a href="/group-intake">New patient intake information</a></p>';
  } else if (state === "uncertain") {
    content = '<h1>Check in with your provider</h1><p>We couldn’t confirm your check-in. Please let your provider know you’ve arrived rather than submitting again.</p><p><a href="/group-intake">New patient intake information</a></p>';
  } else {
    content = '<h1>Group Visit Check-In</h1><p>Enter your first and last name to let your provider know you’ve arrived.</p>' +
      (state === "invalid" ? '<p class="error" role="alert">Please enter a valid first and last name.</p>' : "") +
      '<form method="post" action="/group-check-in"><label for="first">First name</label><input id="first" name="firstName" autocomplete="given-name" maxlength="80" required><label for="last">Last name</label><input id="last" name="lastName" autocomplete="family-name" maxlength="80" required><div class="trap" aria-hidden="true"><label for="website">Leave this blank</label><input id="website" name="website" tabindex="-1" autocomplete="off"></div><button type="submit">Check In</button></form>';
  }
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Group Visit Check-In | Go Chiro Mobile</title><style>' + css + '</style></head><body><main><p>Go Chiro Mobile · ' + date.format(now) + '</p>' + content + '</main></body></html>', {
    status, headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
  });
}

async function readSmallBody(request: Request): Promise<string | null> {
  if (!request.body || Number(request.headers.get("content-length") ?? 0) > CHECK_IN_LIMIT) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let result = "";
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.length;
      if (total > CHECK_IN_LIMIT) {
        await reader.cancel();
        return null;
      }
      result += decoder.decode(part.value, { stream: true });
    }
    return result + decoder.decode();
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function acceptGroupCheckIn(
  request: Request, now: Date, enabled: boolean, append: (row: string[]) => Promise<void>
): Promise<Response> {
  if (!enabled) return checkInPage("offline", now, 503);
  if (request.headers.get("origin") !== new URL(request.url).origin ||
      request.headers.get("sec-fetch-site") === "cross-site") return checkInPage("invalid", now, 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded") {
    return checkInPage("invalid", now, 415);
  }
  const body = await readSmallBody(request);
  const row = body == null ? null : rosterRecord(new URLSearchParams(body), now);
  if (!row) return checkInPage("invalid", now, 400);
  try {
    await append(row);
  } catch {
    // A provider timeout can be an uncertain commit. Do not retry automatically.
    return checkInPage("uncertain", now, 503);
  }
  return new Response(null, { status: 303, headers: { ...headers, Location: CHECK_IN_PATH + "?checked-in=1" } });
}
