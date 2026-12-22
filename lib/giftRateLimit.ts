import { createHash } from "node:crypto";
const windowMs = 15 * 60 * 1000;
const failures = new Map<string, number[]>();
function keys(headers: Headers, zip: string) {
  const ip = headers.get("x-vercel-forwarded-for") || headers.get("x-real-ip") || "unknown";
  return ["ip:" + createHash("sha256").update(ip).digest("hex"), "zip:" + zip, "global"];
}
function recent(key: string, now: number) {
  const values = (failures.get(key) || []).filter(t => t > now - windowMs);
  if (values.length) failures.set(key, values); else failures.delete(key);
  return values;
}
export function giftRateLimited(headers: Headers, zip: string) {
  const now = Date.now();
  return keys(headers, zip).some((key, i) => recent(key, now).length >= [8,20,60][i]);
}
export function recordGiftFailure(headers: Headers, zip: string) {
  const now = Date.now();
  for (const key of failures.keys()) recent(key, now);
  for (const key of keys(headers, zip)) failures.set(key, [...recent(key, now), now].slice(-60));
}
export function resetGiftIp(headers: Headers) { failures.delete(keys(headers, "")[0]); }
export const giftRateLimitHeaders = { "Retry-After": "900", "Cache-Control": "no-store" };
