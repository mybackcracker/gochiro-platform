import { giftStore } from "@/lib/gifts/registry";
import { certificateToken, safeEqual, PRIVATE_HEADERS } from "@/lib/gifts/security";
import { certificateHtml } from "@/lib/gifts/certificate";
import { reconcileGiftPayment } from "@/lib/gifts/service";

export const runtime = "nodejs";
export async function GET(request: Request) {
  const url = new URL(request.url), id = url.searchParams.get("id") || "", token = url.searchParams.get("token") || "";
  try {
    if (!/^[A-Za-z0-9_-]{40}$/.test(id) || !safeEqual(certificateToken(id), token)) throw new Error("Invalid certificate.");
    let record = await giftStore.get("id", id);
    if (record?.paymentId) record = await reconcileGiftPayment(giftStore, record.paymentId);
    if (!record || record.paymentStatus !== "COMPLETED" || record.cancelled || record.refundHold || !record.remainingCents) throw new Error("Unavailable certificate.");
    return new Response(certificateHtml(record), { headers: { ...PRIVATE_HEADERS, "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" } });
  } catch {
    return new Response("This certificate is unavailable. Call or text 610-494-0412 for help.", { status: 404, headers: PRIVATE_HEADERS });
  }
}
