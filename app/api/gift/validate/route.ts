import { NextRequest, NextResponse } from "next/server";
import { giftLedgerConfigured, validateGift } from "@/lib/giftLedger";
import { normalizeGiftCode, normalizeGiftZip, giftVisitAllowed } from "@/lib/giftRedemption";
import { findRegion } from "@/lib/gochiro";

export async function POST(req: NextRequest) {
  const respond = (data: object, status: number) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
  if (!giftLedgerConfigured()) return respond({ error: "Online redemption is not available right now." }, 503);
  try {
    const body = await req.json();
    const code = normalizeGiftCode(body?.code);
    const zip = normalizeGiftZip(body?.zip);
    if (!code || !zip) return respond({ error: "Enter your complete certificate number and service ZIP." }, 400);
    const gift = await validateGift(code, zip);
    if (!gift || !giftVisitAllowed(zip, gift.visit, findRegion(zip)!, 1)) {
      return respond({ error: "This certificate could not be redeemed. Check the code and service ZIP, or contact us." }, 400);
    }
    return respond({ gift }, 200);
  } catch {
    return respond({ error: "Unable to verify the certificate right now. Please try again later." }, 503);
  }
}
