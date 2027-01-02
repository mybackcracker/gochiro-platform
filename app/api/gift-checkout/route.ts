import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { SCHEMA_SITE_URL } from "@/lib/businessSchema";
import { giftDayLabel, giftPrice } from "@/lib/giftPricing";
import { createSquareCheckout, giftSquareEnvironment } from "@/lib/squareCheckout";

export async function POST(request: NextRequest) {
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      !request.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ error: "Start checkout from the gift page." }, { status: 403 });
  }

  const environment = giftSquareEnvironment();
  if (!environment) {
    return NextResponse.json({ error: "Please text us to arrange payment." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const price = giftPrice(body?.selection);
  const attempt = body?.attempt;
  if (price.status !== "priced" || price.day !== "weekday" ||
      price.newCount !== price.count || typeof attempt !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(attempt)) {
    return NextResponse.json({ error: "Please check the gift details and try again." }, { status: 400 });
  }

  const reference = createHash("sha256").update(JSON.stringify([attempt, price])).digest("hex");
  const name = `Go Chiro Mobile Gift Visit for ${price.count}`;
  try {
    const checkout = await createSquareCheckout({
      name,
      environment,
      amount: price.amount,
      idempotencyKey: `gift-${reference}`,
      note: `Gift ${reference.slice(0, 12)} | ${giftDayLabel(price.day)} | ${price.region} | ${price.count} total / ${price.newCount} first-time visits`,
      redirectUrl: `${SCHEMA_SITE_URL}/gift/checkout`,
    });
    return NextResponse.json({ url: checkout.url });
  } catch {
    console.error("Square could not create a gift checkout.");
    return NextResponse.json({ error: "Square is unavailable right now. Try again or text us." }, { status: 502 });
  }
}
