import { findRegion, priceFor, VISITS, ZIPS, type Region } from "../gochiro";

export const GIFT_VISITS = ["new-patient", "maintenance", "priority-standard", "priority-upgraded", "care-plan"] as const;
export type GiftVisit = typeof GIFT_VISITS[number];
export const POLICY_VERSION = "weekday-gifts-2026-12-14-draft-1";
export const GIFT_TERMS = [
  "Valid for weekday appointments only, subject to availability. No appointment is reserved by purchase.",
  "No expiration date and no activation, inactivity, replacement, or other certificate fees.",
  "The purchased visit remains covered in its stated region despite later price increases, while the certificate is unused.",
  "New patients must receive a first visit. Existing-patient visit types require eligibility; Care Plan visits require an established care plan. Evaluation determines appropriate care; treatment is not guaranteed.",
  "Transfers require Go Chiro Mobile to confirm the new recipient’s ZIP code and visit eligibility. A different region or visit may require an additional payment, quoted before scheduling.",
  "If applied to a lower-priced eligible visit, unused paid value remains available. After partial use, the remaining certificate is a dollar credit rather than a promise of another complete visit.",
  "Unused certificates may be refunded to the original payment method. Contact the practice for unused-value or refund requests. Rights required by law are preserved.",
  "Call or text 610-494-0412 with the certificate number to arrange care. Do not pay again through the ordinary scheduler. Group, accident, and work-injury visits are excluded.",
] as const;

export function regionLabel(region: Region) {
  return region.replace("MainLine", "Main Line").replace("WestChester", "West Chester");
}
export function giftQuote(zip: string, visit: string) {
  if (!/^\d{5}$/.test(zip) || !GIFT_VISITS.includes(visit as GiftVisit)) return null;
  const region = findRegion(zip);
  if (!region) return null;
  const amount = priceFor(region, visit as GiftVisit);
  if (amount === null) return null;
  return { zip, region, visit: visit as GiftVisit, visitLabel: VISITS[visit as GiftVisit].label,
    coverage: "Weekday only" as const, amountCents: Math.round(amount * 100), policyVersion: POLICY_VERSION };
}
export type GiftQuote = NonNullable<ReturnType<typeof giftQuote>>;
export function giftCatalog() {
  return (Object.keys(ZIPS) as Region[]).flatMap(region => GIFT_VISITS.map(visit => ({
    ...giftQuote(ZIPS[region][0], visit)!, regionLabel: regionLabel(region), zips: ZIPS[region],
    itemName: `Go Chiro Mobile Gift Certificate — ${regionLabel(region)} — ${VISITS[visit].label} — Weekday only`,
    paymentLinkId: null, checkoutUrl: null, verification: "Merchant verification required",
  })));
}
