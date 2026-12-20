import { findRegion, priceFor, tierForRegion, PAYMENT_LINKS, VISITS, type Region, type Tier } from "./gochiro";

export type GiftCheckout = { price: number; url: string };
export type GiftCheckouts = Record<Tier, GiftCheckout>;

// These are dedicated gift-certificate links, never the existing visit links.
// Keep the reviewed Square price beside the link. Unconfigured/stale links fail closed.
export const GIFT_CHECKOUTS: GiftCheckouts = {
  standard: { price: 100, url: "" },
  premium: { price: 160, url: "" },
};

function validSquareLink(url: string): boolean {
  if (Object.values(PAYMENT_LINKS).some(links => Object.values(links).includes(url))) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" &&
      parsed.hostname === "square.link" &&
      !parsed.username && !parsed.password && !parsed.port &&
      /^\/u\/[A-Za-z0-9]+\/?$/.test(parsed.pathname) &&
      !parsed.search && !parsed.hash;
  } catch {
    return false;
  }
}

export function giftQuote(zip: string): { zip: string; region: Region; tier: Tier; price: number } | null {
  const normalized = zip.trim();
  if (!/^\d{5}$/.test(normalized)) return null;
  const region = findRegion(normalized);
  if (!region) return null;
  const price = priceFor(region, "new-patient");
  if (price === null) return null;
  return { zip: normalized, region, tier: tierForRegion(region), price };
}

export function giftCheckoutFor(zip: string, checkouts: GiftCheckouts = GIFT_CHECKOUTS): string | null {
  const quote = giftQuote(zip);
  if (!quote) return null;
  const checkout = checkouts[quote.tier];
  return checkout.price === quote.price && validSquareLink(checkout.url) ? checkout.url : null;
}

export function giftProgramReady(checkouts: GiftCheckouts = GIFT_CHECKOUTS): boolean {
  return checkouts.standard.url !== checkouts.premium.url &&
    (["standard", "premium"] as const).every(tier =>
      checkouts[tier].price === VISITS["new-patient"][tier] && validSquareLink(checkouts[tier].url));
}

export function giftCheckoutLink(zip: string, checkouts: GiftCheckouts = GIFT_CHECKOUTS): string | null {
  return giftProgramReady(checkouts) ? giftCheckoutFor(zip, checkouts) : null;
}
