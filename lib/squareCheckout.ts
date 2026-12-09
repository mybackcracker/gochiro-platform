import "next/dist/compiled/server-only";

import {
  groupVisitTotal,
  isValidGroupVisitComposition,
  type GroupVisitComposition,
  type Region,
} from "./gochiro";

type SquareEnvironment = "sandbox" | "production";

export interface GroupCheckoutInput {
  region: Region;
  dateISO: string;
  composition: GroupVisitComposition;
  buyerEmail?: string;
  idempotencyKey?: string;
}

export interface GroupCheckoutResult {
  url: string;
  amount: number;
  paymentLinkId?: string;
  orderId?: string;
  environment: SquareEnvironment;
}

function squareEnvironment(): SquareEnvironment {
  const value = process.env.SQUARE_ENVIRONMENT;
  if (value === "sandbox" || value === "production") return value;
  throw new Error("Square environment is not configured.");
}

function squareBaseUrl(environment: SquareEnvironment): string {
  return environment === "production"
    ? "https://connect.squareup.com"
    : "https://connect.squareupsandbox.com";
}

export async function createGroupCheckoutLink(input: GroupCheckoutInput): Promise<GroupCheckoutResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateISO)) {
    throw new Error("Invalid appointment date.");
  }
  if (!isValidGroupVisitComposition(input.composition)) {
    throw new Error("Invalid Group Visit composition.");
  }

  const amount = groupVisitTotal(input.region, input.composition, input.dateISO);
  return createSquareCheckout({
    amount,
    name: "Go Chiro Mobile Group Visit",
    note: `Group Visit — ${input.dateISO}; ${input.composition.newCount} new, ${input.composition.existingCount} existing`,
    idempotencyKey: input.idempotencyKey,
    buyerEmail: input.buyerEmail,
  });
}

export function giftSquareEnvironment(): SquareEnvironment | undefined {
  const env = process.env;
  if (!env.SQUARE_ACCESS_TOKEN || !env.SQUARE_LOCATION_ID) return;

  if (env.VERCEL_ENV === "preview" &&
      env.VERCEL_GIT_COMMIT_REF === "proposal/christmas-gift-visits") {
    const enabled = env.GIFT_CHECKOUT_ENABLED ?? env.gift_checkout_enabled;
    const environment = env.square_environment ?? env.SQUARE_ENVIRONMENT;
    if (enabled?.trim() === "true" && environment?.trim() === "sandbox") return "sandbox";
    return;
  }

  if (env.GIFT_CHECKOUT_ENABLED !== "true") return;
  if (env.SQUARE_ENVIRONMENT === "sandbox" || env.SQUARE_ENVIRONMENT === "production") {
    return env.SQUARE_ENVIRONMENT;
  }
}

export function giftSquareEnabled() {
  return giftSquareEnvironment() !== undefined;
}

export async function createSquareCheckout(input: {
  amount: number;
  name: string;
  note: string;
  idempotencyKey?: string;
  buyerEmail?: string;
  redirectUrl?: string;
  environment?: SquareEnvironment;
}): Promise<GroupCheckoutResult> {
  const accessToken = process.env.SQUARE_ACCESS_TOKEN;
  const locationId = process.env.SQUARE_LOCATION_ID;
  const environment = input.environment ?? squareEnvironment();

  if (!accessToken || !locationId) {
    throw new Error("Square credentials are not configured.");
  }
  const squareBody: Record<string, unknown> = {
    idempotency_key: input.idempotencyKey || crypto.randomUUID(),
    description: input.name,
    quick_pay: {
      name: input.name,
      price_money: { amount: Math.round(input.amount * 100), currency: "USD" },
      location_id: locationId,
    },
    payment_note: input.note,
  };

  if (input.buyerEmail?.trim()) {
    squareBody.pre_populated_data = { buyer_email: input.buyerEmail.trim() };
  }
  if (input.redirectUrl) {
    squareBody.checkout_options = { redirect_url: input.redirectUrl };
  }

  const response = await fetch(`${squareBaseUrl(environment)}/v2/online-checkout/payment-links`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "Square-Version": "2026-09-16",
    },
    body: JSON.stringify(squareBody),
    cache: "no-store",
  });

  const data = (await response.json()) as {
    payment_link?: { url?: string; id?: string; order_id?: string };
    errors?: Array<{ detail?: string; code?: string }>;
  };

  if (!response.ok || !data.payment_link?.url) {
    const detail =
      data.errors?.map((error) => error.detail || error.code).filter(Boolean).join(" ") ||
      "Square could not create a checkout link.";
    throw new Error(detail);
  }

  return {
    url: data.payment_link.url,
    amount: input.amount,
    paymentLinkId: data.payment_link.id,
    orderId: data.payment_link.order_id,
    environment,
  };
}
