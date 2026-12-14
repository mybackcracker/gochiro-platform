import { validSquareSignature, PRIVATE_HEADERS } from "@/lib/gifts/security";
import { giftStore } from "@/lib/gifts/registry";
import { reconcileGiftPayment, deliverGift } from "@/lib/gifts/service";
import { sendGiftEmail } from "@/lib/gifts/email";
import { squareRequest } from "@/lib/gifts/square";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 262144 || !validSquareSignature(raw, request.headers.get("x-square-hmacsha256-signature") || "")) {
    return new Response("Invalid signature", { status: 403, headers: PRIVATE_HEADERS });
  }
  try {
    const event = JSON.parse(raw);
    let paymentId: string | undefined;
    if (["payment.created", "payment.updated"].includes(event.type)) paymentId = event.data?.object?.payment?.id;
    if (["refund.created", "refund.updated"].includes(event.type)) paymentId = event.data?.object?.refund?.payment_id;
    if (event.type === "dispute.created" || event.type === "dispute.state.updated") {
      const dispute = event.data?.object?.dispute;
      paymentId = dispute?.disputed_payment?.payment_id;
      if (!paymentId && dispute?.id) paymentId = (await squareRequest(`/v2/disputes/${encodeURIComponent(dispute.id)}`)).dispute?.disputed_payment?.payment_id;
      if (paymentId) {
        const record = await reconcileGiftPayment(giftStore, paymentId);
        if (record) {
          const { mutateGift } = await import("@/lib/gifts/model");
          await mutateGift(giftStore, record.id, r => ({ ...r, refundHold: true, paymentStatus: "REVIEW" }));
        }
      }
      return new Response("OK", { headers: PRIVATE_HEADERS });
    }
    if (paymentId) {
      const record = await reconcileGiftPayment(giftStore, paymentId);
      if (record && ["refund.created", "refund.updated"].includes(event.type)) {
        const { mutateGift } = await import("@/lib/gifts/model");
        await mutateGift(giftStore, record.id, r => ({ ...r, refundHold: true }));
      } else if (record) await deliverGift(giftStore, record.id, sendGiftEmail);
    }
    return new Response("OK", { headers: PRIVATE_HEADERS });
  } catch {
    // Square retries transient verification/registry failures. Delivery claims prevent duplicate issuance.
    return new Response("Gift processing needs retry", { status: 503, headers: PRIVATE_HEADERS });
  }
}
