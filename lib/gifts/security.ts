import "next/dist/compiled/server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export function secret(name: string) {
  const value = process.env[name];
  if (!value || value.length < 32) throw new Error("Gift security is not configured.");
  return value;
}
export function signature(secretValue: string, value: string) {
  return createHmac("sha256", secretValue).update(value).digest("base64url");
}
export function safeEqual(a: string, b: string) {
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
export function certificateToken(id: string) { return signature(secret("GIFTS_CERTIFICATE_SECRET"), `certificate:${id}`); }
export function validSquareSignature(raw: string, received: string) {
  const url = process.env.GIFTS_SQUARE_WEBHOOK_URL;
  const key = process.env.GIFTS_SQUARE_WEBHOOK_SIGNATURE_KEY;
  if (!url || !key) return false;
  return safeEqual(createHmac("sha256", key).update(url + raw).digest("base64"), received);
}
export const PRIVATE_HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow", "X-Content-Type-Options": "nosniff" };
export function checkoutReady() {
  return process.env.GIFTS_CHECKOUT_ENABLED === "true" && process.env.GIFTS_POLICY_APPROVED === "true" &&
    process.env.GIFTS_MERCHANT_REVIEWED === "true" &&
    !!process.env.GIFTS_REGISTRY_URL && !!process.env.GIFTS_REGISTRY_SECRET && !!process.env.GIFTS_CERTIFICATE_SECRET &&
    !!process.env.GIFTS_SQUARE_WEBHOOK_SIGNATURE_KEY && !!process.env.GIFTS_SQUARE_WEBHOOK_URL &&
    !!process.env.SQUARE_ACCESS_TOKEN && !!process.env.SQUARE_LOCATION_ID &&
    (process.env.SQUARE_ENVIRONMENT === "production" || process.env.SQUARE_ENVIRONMENT === "sandbox") &&
    (process.env.VERCEL_ENV !== "preview" || process.env.SQUARE_ENVIRONMENT === "sandbox");
}
