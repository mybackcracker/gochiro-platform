import "next/dist/compiled/server-only";
import { createHash, createHmac } from "node:crypto";
import { giftRedemptionEnabled, validGiftEntitlement, type GiftEntitlement, type GiftVisit } from "./giftRedemption";

export function hashGiftCode(code: string): string {
  return createHash("sha256").update("gochiro-gift:v1:" + code).digest("hex");
}

type GiftRequest =
  | { action: "validate"; codeHash: string; zip: string }
  | { action: "reserve"; codeHash: string; zip: string; visit: GiftVisit; reservationId: string; start: string }
  | { action: "confirm" | "release"; reservationId: string }
  | { action: "issue"; codeHash: string; zip: string; paymentId: string }
  | { action: "markSent"; paymentId: string };
type Result = { ok: true; gift?: GiftEntitlement; delivery?: "send" | "sent" | "pending" } | { ok: false; reason: "invalid" | "conflict" | "collision" | "rate_limited" };

export class GiftRateLimitError extends Error {}
export function giftLedgerConfigured(): boolean {
  const url = process.env.GOCHIRO_GIFT_LEDGER_URL || "";
  const secret = process.env.GOCHIRO_GIFT_LEDGER_SECRET || "";
  const urlValid = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url);
  const secretValid = /^[0-9a-f]{64}$/.test(secret);
  if (!giftRedemptionEnabled || !urlValid || !secretValid) console.warn("Gift ledger readiness", { enabled: giftRedemptionEnabled, urlValid, secretValid });
  return giftRedemptionEnabled && urlValid && secretValid;
}

async function callGiftLedger(request: GiftRequest): Promise<Result> {
  if (!giftLedgerConfigured()) throw new Error("Gift redemption unavailable.");
  const timestamp = Date.now();
  const payload = JSON.stringify({ ...request, timestamp });
  const signature = createHmac("sha256", process.env.GOCHIRO_GIFT_LEDGER_SECRET!).update(payload).digest("hex");
  const response = await fetch(process.env.GOCHIRO_GIFT_LEDGER_URL!, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ payload, signature }),
    cache: "no-store",
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error("Gift ledger unavailable.");
  const result: unknown = await response.json();
  if (!result || typeof result !== "object") throw new Error("Gift ledger returned invalid response.");
  const r = result as Result;
  if (r.ok === false && r.reason === "rate_limited") throw new GiftRateLimitError("Too many attempts");
  if (r.ok === false && ["invalid", "conflict", "collision"].includes(r.reason)) return r;
  if (r.ok !== true || (request.action === "validate" && !validGiftEntitlement(r.gift))) {
    throw new Error("Gift ledger returned invalid response.");
  }
  return r;
}

export async function validateGift(code: string, zip: string): Promise<GiftEntitlement | null> {
  const result = await callGiftLedger({ action: "validate", codeHash: hashGiftCode(code), zip });
  return result.ok && result.gift ? result.gift : null;
}
export async function reserveGift(input: { code: string; zip: string; visit: GiftVisit; reservationId: string; start: string }): Promise<boolean> {
  const { code, ...rest } = input;
  return (await callGiftLedger({ action: "reserve", codeHash: hashGiftCode(code), ...rest })).ok;
}
export async function confirmGift(reservationId: string): Promise<void> {
  if (!(await callGiftLedger({ action: "confirm", reservationId })).ok) throw new Error("Gift confirmation not recorded.");
}

export async function releaseGift(reservationId: string): Promise<void> {
  if (!(await callGiftLedger({ action: "release", reservationId })).ok) throw Error("Gift release not recorded");
}
export async function claimGiftDelivery(paymentId: string, code: string, zip: string): Promise<"send" | "sent" | "pending" | "collision"> {
  const r = await callGiftLedger({ action: "issue", paymentId, zip, codeHash: hashGiftCode(code) });
  if (!r.ok && r.reason === "collision") return "collision";
  if (!r.ok || !r.delivery || !["send", "sent", "pending"].includes(r.delivery)) throw Error("Gift issuance unavailable");
  return r.delivery;
}
export async function markGiftSent(paymentId: string): Promise<void> {
  if (!(await callGiftLedger({ action: "markSent", paymentId })).ok) throw Error("Gift delivery confirmation unavailable");
}
