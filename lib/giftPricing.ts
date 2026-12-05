import {
  findRegion, groupVisitTotal, isValidGroupVisitComposition, isVisitAllowedOnDay,
  priceForDate,
} from "./gochiro";
import { zipRoute } from "./zipRouting";

// These dates select existing day-of-week rates only. A gift does not reserve a date.
const DAY_PRICING = {
  weekday: { label: "Weekday", date: "2026-01-05", day: 1 },
  saturday: { label: "Saturday", date: "2026-01-10", day: 6 },
  sunday: { label: "Sunday", date: "2026-01-11", day: 0 },
} as const;

export const GIFT_DAYS = Object.keys(DAY_PRICING) as (keyof typeof DAY_PRICING)[];
export function giftDayLabel(day: keyof typeof DAY_PRICING) {
  return DAY_PRICING[day].label;
}

export type GiftSelection = {
  zip: string;
  count: number;
  newCount: number | null;
  day: keyof typeof DAY_PRICING | "";
};

export function giftPrice(input: unknown) {
  if (!input || typeof input !== "object") return { status: "invalid" } as const;
  const { zip, count, newCount, day } = input as Partial<GiftSelection>;
  if (typeof zip !== "string" || !/^\d{5}$/.test(zip) ||
      typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > 6 ||
      (newCount !== null && (typeof newCount !== "number" ||
        !Number.isInteger(newCount) || newCount < 0 || newCount > count)) ||
      (day !== "" && (!day || !GIFT_DAYS.includes(day)))) {
    return { status: "invalid" } as const;
  }
  if (zipRoute(zip) === "not-pennsylvania") return { status: "outside-pa" } as const;
  const region = findRegion(zip);
  if (!region || newCount === null || !day) return { status: "quote" } as const;

  const date = DAY_PRICING[day].date;
  const visit = newCount === 1 ? "new-patient" : "maintenance";
  if (count === 1 && !isVisitAllowedOnDay(visit, DAY_PRICING[day].day)) {
    return { status: "quote" } as const;
  }

  const composition = { newCount, existingCount: count - newCount };
  const amount = count === 1
    ? priceForDate(region, visit, date)
    : isValidGroupVisitComposition(composition) ? groupVisitTotal(region, composition, date) : null;
  if (amount === null) return { status: "quote" } as const;
  return { status: "priced", amount, day, count, newCount, region } as const;
}
