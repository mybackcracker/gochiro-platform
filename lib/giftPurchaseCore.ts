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
  const giver = delivery.purchaser ? "A gift from " + delivery.purchaser : "";
  const intro = "Someone who cares about your health has given you a chiropractic home visit.";
  const terms = "An initial chiropractic home visit with Dr. David DeFries, including a comprehensive evaluation and treatment when clinically appropriate.";
  const coverage = "Your weekday visit at the service ZIP shown is already paid for. Appointment availability and normal scheduling policies apply.";
  const text = ["GO CHIRO MOBILE", "GIFT CERTIFICATE", "Congratulations, " + delivery.recipient + "!", intro, giver, "Your gift includes:", terms, coverage, "Redeem your gift certificate: " + redeemUrl, "Schedule whenever you’re ready.", "Certificate number: " + code, "Service ZIP: " + zip, "Dr. David DeFries, DC · 610-494-0412"].filter(Boolean).join("\n\n");
  return { subject: "Your Go Chiro Mobile gift certificate", text, html:
    '<div style="font-family:Arial,sans-serif;color:#173b57;max-width:620px;margin:auto;padding:8px;background:#173b57"><div style="background:#fff;border:2px solid #b99a59;padding:24px;text-align:center">' +
    '<p style="font-size:15px;font-weight:bold;letter-spacing:2px">GO CHIRO MOBILE</p><p style="font-size:13px;letter-spacing:2px;color:#82662e">GIFT CERTIFICATE</p>' +
    '<h1 style="font-family:Georgia,serif;font-size:30px;margin:24px 0 16px">Congratulations, ' + html(delivery.recipient) + '!</h1>' +
    '<p style="font-size:17px;line-height:1.6">' + intro + '</p>' + (giver ? '<p style="font-style:italic">' + html(giver) + '</p>' : '') +
    '<div style="background:#faf7ef;border:1px solid #d9c9a4;padding:18px;text-align:left;margin:24px 0"><h2 style="font-size:19px;margin:0 0 10px">Your gift includes</h2><p style="line-height:1.6;margin:0">' + terms + '</p><p style="line-height:1.6;margin-bottom:0">' + coverage + '</p></div>' +
    '<p><a style="display:inline-block;background:#173b57;color:#fff;padding:15px 22px;text-decoration:none;border-radius:6px;font-weight:bold" href="' + html(redeemUrl) + '">Redeem Your Gift Certificate</a></p>' +
    '<p style="font-size:15px">Schedule whenever you’re ready.</p><p style="font-size:14px;border-top:1px solid #b99a59;padding-top:18px">Certificate number: <strong>' + html(code) + '</strong><br>Service ZIP: ' + html(zip) + '</p>' +
    '<p style="font-size:13px">Dr. David DeFries, DC<br>610-494-0412</p></div></div>'
  };
}
