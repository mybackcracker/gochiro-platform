import { certificateHtml } from "@/lib/gifts/certificate";
import { giftQuote } from "@/lib/gifts/catalog";
import { PRIVATE_HEADERS } from "@/lib/gifts/security";
import type { GiftRecord } from "@/lib/gifts/model";

export const runtime = "nodejs";
export async function GET() {
  if (process.env.VERCEL_ENV === "production") return new Response("Not found", { status: 404 });
  const sample: GiftRecord = { id: "sample", version: 1, fingerprint: "sample", createdAt: "", quote: giftQuote("19014", "new-patient")!,
    purchaserName: "", purchaserEmail: "", recipientName: "Someone special", certificateNumber: "SAMPLE-NOT-VALID", paymentStatus: "PENDING", refundedCents: 0,
    remainingCents: 0, delivery: "pending", redemptionStatus: "unused", refundHold: false, cancelled: false, events: [] };
  return new Response(certificateHtml(sample, true), { headers: { ...PRIVATE_HEADERS, "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'" } });
}
