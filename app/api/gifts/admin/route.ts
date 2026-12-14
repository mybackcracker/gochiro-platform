import { certificateToken, PRIVATE_HEADERS, safeEqual, secret } from "@/lib/gifts/security";
import { giftStore } from "@/lib/gifts/registry";
import { mutateGift, redeemRecord } from "@/lib/gifts/model";
import { deliverGift, reconcileGiftPayment } from "@/lib/gifts/service";
import { giftLinkInventory, getSquarePayment, paymentMatches, squareConfig } from "@/lib/gifts/square";
import { giftCatalog } from "@/lib/gifts/catalog";
import { findRegion } from "@/lib/gochiro";
import { sendGiftEmail } from "@/lib/gifts/email";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    if (!safeEqual(request.headers.get("authorization") || "", `Bearer ${secret("GIFTS_ADMIN_TOKEN")}`)) {
      return Response.json({ error: "Access denied." }, { status: 401, headers: PRIVATE_HEADERS });
    }
  } catch { return Response.json({ error: "Gift administration is not configured." }, { status: 503, headers: PRIVATE_HEADERS }); }
  try {
    const raw = await request.text();
    if (raw.length > 4096) throw new Error("Request too large.");
    const b = JSON.parse(raw);
    if (b.action === "inventory") return Response.json({ catalog: giftCatalog(), links: await giftLinkInventory() }, { headers: PRIVATE_HEADERS });
    if (typeof b.certificateNumber !== "string") throw new Error("Enter a certificate number.");
    let r = await giftStore.get("certificateNumber", b.certificateNumber.trim().toUpperCase());
    if (!r) throw new Error("Certificate not found.");
    if (r.paymentId) r = (await reconcileGiftPayment(giftStore, r.paymentId))!;
    if (b.action === "redeem") {
      if (typeof b.operationId !== "string" || !/^[0-9a-f-]{36}$/i.test(b.operationId)) throw new Error("Invalid operation.");
      r = await mutateGift(giftStore, r.id, current => redeemRecord(current, b));
    } else if (b.action === "hold-refund") {
      r = await mutateGift(giftStore, r.id, current => ({ ...current, refundHold: true }));
    } else if (b.action === "clear-hold") {
      if (b.reviewConfirmed !== true || !r.paymentId || !r.remainingCents || r.refundedCents >= r.quote.amountCents) throw new Error("Review is incomplete.");
      const verified = await getSquarePayment(r.paymentId);
      if (verified.status !== "COMPLETED" || !paymentMatches(r, verified, squareConfig().location)) throw new Error("Payment does not match the certificate.");
      r = await mutateGift(giftStore, r.id, current => ({ ...current, refundHold: false, paymentStatus: "COMPLETED",
        events: [...current.events, { id: crypto.randomUUID(), action: "owner-cleared-hold", at: new Date().toISOString() }] }));
    } else if (b.action === "transfer") {
      if (typeof b.recipientName !== "string" || b.recipientName.length > 100 || /[\r\n\x00-\x1f]/.test(b.recipientName) ||
        typeof b.zip !== "string" || findRegion(b.zip) !== r.quote.region || b.eligibilityConfirmed !== true) throw new Error("Confirm eligibility and a ZIP in the same region. Other transfers need an individual quote.");
      r = await mutateGift(giftStore, r.id, current => {
        if (current.paymentStatus !== "COMPLETED" || current.refundHold || current.cancelled || !current.remainingCents) throw new Error("Transfer unavailable.");
        return { ...current, recipientName: b.recipientName.trim(), quote: { ...current.quote, zip: b.zip } };
      });
    } else if (b.action === "retry-delivery") {
      if (b.mailboxChecked !== true) throw new Error("Check the sending mailbox before retrying delivery.");
      r = await mutateGift(giftStore, r.id, current => {
        if (current.delivery !== "review" && !(current.delivery === "sending" && Date.now() - Date.parse(current.deliveryStartedAt || "") > 300000)) throw new Error("Delivery does not need a retry.");
        return { ...current, delivery: "pending" };
      });
      await deliverGift(giftStore, r.id, sendGiftEmail);
      r = (await giftStore.get("id", r.id))!;
    } else if (b.action !== "lookup") throw new Error("Unknown action.");
    return Response.json({ record: r, printableUrl: r.paymentStatus === "COMPLETED" && !r.refundHold && !r.cancelled && r.remainingCents
      ? `/api/gifts/certificate?id=${encodeURIComponent(r.id)}&token=${encodeURIComponent(certificateToken(r.id))}` : null }, { headers: PRIVATE_HEADERS });
  } catch {
    return Response.json({ error: "Unable to complete this action. Look up the certificate again and confirm its status and eligibility." }, { status: 409, headers: PRIVATE_HEADERS });
  }
}
