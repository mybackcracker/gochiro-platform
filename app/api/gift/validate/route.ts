import { NextRequest, NextResponse } from "next/server";
import { giftLedgerConfigured, validateGift, GiftRateLimitError } from "@/lib/giftLedger";
import { normalizeGiftCode, normalizeGiftZip, giftVisitAllowed } from "@/lib/giftRedemption";
import { giftRateLimited, recordGiftFailure, resetGiftIp, giftRateLimitHeaders } from "@/lib/giftRateLimit";
import { findRegion } from "@/lib/gochiro";

export async function POST(req: NextRequest) {
  const respond = (data: object, status: number) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
  if (!giftLedgerConfigured()) return respond({ error: "Online redemption is not available right now." }, 503);
  const limited = () => NextResponse.json({error: "Too many attempts. Try again later."}, {status: 429, headers: giftRateLimitHeaders});
  try {
    const body = await req.json();
    const code = normalizeGiftCode(body?.code);
    const zip = normalizeGiftZip(body?.zip);
    const rateZip = zip || "invalid";
    if (giftRateLimited(req.headers, rateZip)) return limited();
    if (!code || !zip) recordGiftFailure(req.headers, rateZip);
    if (!code || !zip) return respond({ error: "Enter your complete certificate number and service ZIP." }, 400);
    const gift = await validateGift(code, zip);
    if (!gift || !giftVisitAllowed(zip, gift.visit, findRegion(zip)!, 1)) {
      recordGiftFailure(req.headers, rateZip);
      return respond({ error: "This certificate could not be redeemed. Check the code and service ZIP, or contact us." }, 400);
    }
    resetGiftIp(req.headers);
    return respond({ gift }, 200);
  } catch (error) {
    if (error instanceof GiftRateLimitError) return limited();
    return respond({ error: "Unable to verify the certificate right now. Please try again later." }, 503);
  }
}
