// Pure validation and cryptographic binding, independent of Square or Gmail.
import { createHmac, timingSafeEqual } from "node:crypto";

export type GiftSession = {
  orderId: string;
  zip: string;
  amount: number;
  environment: "sandbox" | "production";
  expires: number;
};
export type GiftDelivery = { recipient: string; purchaser: string; destination: "buyer" | "recipient"; email: string };

const idFormat = /^[A-Za-z0-9_-]{1,192}$/;
export function validSquareId(value: unknown): value is string {
  return typeof value === "string" && idFormat.test(value);
}
function signature(secret: string, purpose: string, data: string): string {
  return createHmac("sha256", secret).update(purpose + ":" + data).digest("hex");
}
export function encodeGiftSession(session: GiftSession, secret: string): string {
  const data = Buffer.from(JSON.stringify(session)).toString("base64url");
  return data + "." + signature(secret, "gift-checkout-v1", data);
}
export function decodeGiftSession(token: string, secret: string, now = Date.now()): GiftSession | null {
  if (!/^[A-Za-z0-9_-]{1,1000}\.[0-9a-f]{64}$/.test(token)) return null;
  const [data, sig] = token.split(".");
  if (!timingSafeEqual(Buffer.from(sig, "hex"), Buffer.from(signature(secret, "gift-checkout-v1", data), "hex"))) return null;
  try {
    const value: GiftSession = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (!validSquareId(value.orderId) || !/^\d{5}$/.test(value.zip) ||
        ![10000, 16000].includes(value.amount) ||
        !["sandbox", "production"].includes(value.environment) ||
        !Number.isSafeInteger(value.expires) || value.expires <= now) return null;
    return value;
  } catch { return null; }
}
export function giftCodeForPayment(paymentId: string, secret: string, attempt = 0): string {
  if (!validSquareId(paymentId)) throw new Error("Invalid payment reference");
  if (!Number.isSafeInteger(attempt) || attempt < 0) throw Error("Invalid attempt");
  for (let round = 0; ; round++) {
    const sample = parseInt(signature(secret, "gift-code-v2", JSON.stringify([paymentId, attempt, round])).slice(0, 4), 16);
    if (sample < 60000) return "MOVE" + String(sample % 10000).padStart(4, "0");
  }
}
export function normalizeGiftDelivery(input: unknown): GiftDelivery | null {
  if (!input || typeof input !== "object") return null;
  const v = input as Record<string, unknown>;
  const name = (x: unknown) => typeof x === "string" && x.trim().length <= 100 &&
    !/[\x00-\x1f\x7f]/.test(x) ? x.trim() : null;
  const recipient = name(v.recipient);
  const purchaser = name(v.purchaser ?? "");
  // A single mailbox; prevents comma-separated addresses and header injection.
  const email = typeof v.email === "string" ? v.email.trim() : "";
  if (!recipient || purchaser === null || (v.destination !== "buyer" && v.destination !== "recipient") ||
      email.length > 254 || !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/.test(email)) return null;
  return { recipient, purchaser, destination: v.destination, email };
}
type Money = { amount?: number; currency?: string };
export type SquareGiftPayment = {
  id?: string; order_id?: string; location_id?: string; status?: string;
  amount_money?: Money; total_money?: Money; refunded_money?: Money; tip_money?: Money;
  refund_ids?: string[];
};
export function isVerifiedGiftPayment(p: SquareGiftPayment, session: GiftSession, locationId: string): boolean {
  const exact = (money?: Money) => money?.currency === "USD" && money.amount === session.amount;
  const zero = (money?: Money) => !money || (money.currency === "USD" && money.amount === 0);
  return validSquareId(p.id) && p.order_id === session.orderId && p.location_id === locationId &&
    p.status === "COMPLETED" && exact(p.amount_money) && exact(p.total_money) &&
    zero(p.refunded_money) && zero(p.tip_money) && !p.refund_ids?.length;
}
export const GIFT_REDEEM_URL = "https://www.gochiromobile.com/book?start=gift";
export function resolveGiftRedeemUrl(environment: GiftSession["environment"], returnOrigin: string): string {
  if (environment === "production") return GIFT_REDEEM_URL;
  if (environment !== "sandbox") throw Error("Invalid environment");
  const u = new URL(returnOrigin);
  if (u.protocol !== "https:" || u.origin !== returnOrigin || u.username || u.password || u.port ||
      !(u.hostname.endsWith(".vercel.app") || ["www.gochiromobile.com", "gochiromobile.com"].includes(u.hostname))) throw Error("Invalid redemption origin");
  return u.origin + "/book?start=gift";
}
const htmlEntities: Record<string, string> = {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"};
const html = (value: string) => value.replace(/[&<>"']/g, c => htmlEntities[c]);
export function renderGiftEmail(delivery: GiftDelivery, zip: string, code: string, redeemUrl = GIFT_REDEEM_URL) {
  const link = new URL(redeemUrl);
  link.hash = new URLSearchParams({ code, zip }).toString();
  redeemUrl = link.toString();
  const giver = delivery.purchaser ? "From " + delivery.purchaser : "";
  const terms = "One weekday new-patient home visit at the service ZIP shown, including evaluation, treatment when clinically appropriate, and personalized recommendations. No additional payment for the covered visit. Appointment availability and normal scheduling policies apply.";
  const text = ["GO CHIRO MOBILE", "GIFT CERTIFICATE", "Give the gift of better movement.", "To: " + delivery.recipient, giver,
    "Certificate number: " + code, "Service ZIP: " + zip, terms,
    "Redeem at " + redeemUrl + " (your certificate number and ZIP will be filled in automatically).",
    "Dr. David DeFries, DC · Practicing since 2003 · (610) 494-0412"].filter(Boolean).join("\n\n");
  return { subject: "Your Go Chiro Mobile gift certificate", text, html:
    '<div style="font-family:Arial,sans-serif;color:#173b57;max-width:660px;margin:auto;padding:24px;border:3px solid #216498;text-align:center">' +
    '<p style="font-size:15px;font-weight:bold;letter-spacing:2px;color:#216498">GO CHIRO MOBILE</p>' +
    '<h1 style="font-size:32px;margin:12px 0">Gift Certificate</h1><p style="font-size:19px">Give the gift of better movement.</p>' +
    '<p style="font-size:24px;font-weight:bold">To ' + html(delivery.recipient) + '</p>' +
    (giver ? '<p>' + html(giver) + '</p>' : '') +
    '<h2 style="font-size:20px">New Patient Chiropractic Home Visit</h2><div style="background:#eaf3fa;padding:18px">' +
    '<p style="font-size:14px">Certificate number</p><p style="font-size:18px;font-weight:bold;overflow-wrap:anywhere">' + html(code) +
    '</p><p>Service ZIP: ' + html(zip) + '</p></div><p style="line-height:1.5">' + terms +
    '</p><p><a style="display:inline-block;background:#216498;color:white;padding:14px 24px;text-decoration:none;border-radius:6px" href="' +
    html(redeemUrl) + '">Redeem your certificate</a></p><p>Your certificate number and service ZIP will be filled in automatically. Keep this email for your records.</p>' +
    '<p style="border-top:1px solid #c3d4e1;padding-top:16px">Dr. David DeFries, DC<br>Third-generation chiropractor · Practicing since 2003<br>(610) 494-0412</p></div>'
  };
}
