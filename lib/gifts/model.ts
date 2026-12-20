import type { GiftQuote } from "./catalog";

export type GiftRecord = {
  id: string; version: number; fingerprint: string; createdAt: string; quote: GiftQuote;
  purchaserName: string; purchaserEmail: string; recipientName: string;
  certificateNumber: string; paymentStatus: "PENDING" | "COMPLETED" | "REFUNDED" | "REVIEW";
  paymentId?: string; paidAt?: string; refundedCents: number; remainingCents: number;
  orderId?: string; paymentLinkId?: string; checkoutUrl?: string;
  delivery: "pending" | "sending" | "sent" | "review"; deliveryStartedAt?: string; deliveredAt?: string;
  redemptionStatus: "unused" | "partial" | "redeemed"; redemptionDate?: string;
  refundHold: boolean; cancelled: boolean;
  events: Array<{ id: string; action: string; at: string; amountCents?: number }>;
  terms?: string[];
};
export interface GiftStore {
  get(field: "id" | "orderId" | "certificateNumber", value: string): Promise<GiftRecord | null>;
  save(record: GiftRecord, expectedVersion: number): Promise<boolean>;
}
export async function mutateGift(store: GiftStore, id: string, change: (r: GiftRecord) => GiftRecord): Promise<GiftRecord> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const current = await store.get("id", id);
    if (!current) throw new Error("Gift not found.");
    const next = change(structuredClone(current));
    if (JSON.stringify(next) === JSON.stringify(current)) return current;
    if (await store.save({ ...next, version: current.version + 1 }, current.version)) return { ...next, version: current.version + 1 };
  }
  throw new Error("Gift is busy. Try again.");
}

export function redeemRecord(r: GiftRecord, input: { operationId: string; amountCents: number; serviceDelivered: boolean; expectedVersion: number }) {
  if (r.events.some(e => e.id === input.operationId && e.action === "redeem")) return r;
  if (r.version !== input.expectedVersion) throw new Error("Gift changed. Look it up again before redeeming.");
  if (!input.serviceDelivered || r.paymentStatus !== "COMPLETED" || r.refundHold || r.cancelled ||
      !Number.isSafeInteger(input.amountCents) || input.amountCents <= 0 || input.amountCents > r.remainingCents) {
    throw new Error("Certificate cannot be redeemed for this amount.");
  }
  r.remainingCents -= input.amountCents;
  r.redemptionDate = new Date().toISOString();
  r.redemptionStatus = r.remainingCents ? "partial" : "redeemed";
  r.events.push({ id: input.operationId, action: "redeem", at: r.redemptionDate, amountCents: input.amountCents });
  return r;
}
