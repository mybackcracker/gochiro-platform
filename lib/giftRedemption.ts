import { findRegion, tierForRegion, type Region, type VisitType } from "./gochiro";

export type GiftVisit = "new-patient" | "maintenance";
export type GiftEntitlement = { visit: GiftVisit; remaining: number };
export const giftRedemptionEnabled = process.env.NEXT_PUBLIC_GOCHIRO_GIFT_REDEMPTION_ENABLED === "true";

export function normalizeGiftCode(code: unknown): string | null {
  if (typeof code !== "string") return null;
  const normalized = code.trim().toUpperCase();
  const short = normalized.replace(/[\s-]/g, "");
  if (/^MOVE\d{4}$/.test(short)) return short;
  return /^GCM-[0-9A-F]{24}$/.test(normalized) ? normalized : null;
}

export function normalizeGiftZip(zip: unknown): string | null {
  if (typeof zip !== "string") return null;
  const normalized = zip.trim();
  return /^\d{5}$/.test(normalized) && findRegion(normalized) ? normalized : null;
}

export function giftVisitAllowed(zip: string, visit: VisitType, region: Region, day: number): visit is GiftVisit {
  return day >= 1 && day <= 5 && findRegion(zip) === region &&
    (visit === "new-patient" || (visit === "maintenance" && tierForRegion(region) === "standard"));
}

export function validGiftEntitlement(value: unknown): value is GiftEntitlement {
  if (!value || typeof value !== "object") return false;
  const gift = value as GiftEntitlement;
  return (gift.visit === "new-patient" || gift.visit === "maintenance") &&
    Number.isInteger(gift.remaining) && gift.remaining >= 1 &&
    gift.remaining <= (gift.visit === "new-patient" ? 1 : 2);
}
