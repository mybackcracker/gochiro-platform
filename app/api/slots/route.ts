import { NextRequest, NextResponse } from "next/server";
import { listEvents, listPersonalBusyEvents } from "@/lib/googleCalendar";
import { computeAvailableSlots, type Region } from "@/lib/scheduling";
import {
  VISITS,
  SAME_REGION_BUFFER_MIN,
  leadDays,
  isBusinessDay,
  isVisitAllowedOnDay,
  groupVisitDurationMin,
  isValidGroupVisitComposition,
  type VisitType,
} from "@/lib/gochiro";
import { zonedTimeToUtc, parseDateOnly, dayOfWeekFromDateString } from "@/lib/timezone";

const VALID_REGIONS: Region[] = ["East", "West", "Central", "MainLine", "WestChester"];
const FRIDAY_EARLY_CLOSE_REGIONS: Region[] = ["WestChester", "MainLine"];
const PREMIUM_REGIONS: Region[] = ["Central", "MainLine", "WestChester"];

function workHoursFor(region: Region, dayOfWeek: number): { start: number; end: number } {
  if (dayOfWeek === 0) return { start: 9, end: 13 }; // Sunday Priority/New Patient only
  if (dayOfWeek === 6) return { start: 9, end: PREMIUM_REGIONS.includes(region) ? 12 : 13 };
  if (dayOfWeek === 5) return { start: 9, end: FRIDAY_EARLY_CLOSE_REGIONS.includes(region) ? 14 : 16 };
  return { start: 9, end: 18 };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const region = searchParams.get("region") as Region | null;
  const visit = searchParams.get("visit") as VisitType | null;
  const dateParam = searchParams.get("date"); // YYYY-MM-DD

  if (!region || !VALID_REGIONS.includes(region)) {
    return NextResponse.json({ error: "Missing or invalid region." }, { status: 400 });
  }
  if (!visit || !VISITS[visit]) {
    return NextResponse.json({ error: "Missing or invalid visit type." }, { status: 400 });
  }
  if (!dateParam) {
    return NextResponse.json({ error: "Missing date (YYYY-MM-DD)." }, { status: 400 });
  }

  // Group Visit duration depends on participant composition, not a fixed
  // per-type value — see lib/gochiro.ts's VISITS["group-visit"] comment.
  let durationMinOverride: number | null = null;
  if (visit === "group-visit") {
    const newCount = Number(searchParams.get("newCount"));
    const existingCount = Number(searchParams.get("existingCount"));
    const composition = { newCount, existingCount };
    if (!isValidGroupVisitComposition(composition)) {
      return NextResponse.json(
        { error: "Missing or invalid Group Visit participant counts." },
        { status: 400 }
      );
    }
    durationMinOverride = groupVisitDurationMin(composition);
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateParam) || isNaN(new Date(dateParam).getTime())) {
    return NextResponse.json({ error: "Invalid date format." }, { status: 400 });
  }

  if (!isBusinessDay(dateParam)) {
    return NextResponse.json({ slots: [] });
  }

  const dayOfWeek = dayOfWeekFromDateString(dateParam);
  if ((searchParams.get("weekdayOnly") === "true" && (dayOfWeek === 0 || dayOfWeek === 6)) || !isVisitAllowedOnDay(visit, dayOfWeek)) {
    return NextResponse.json({ slots: [] });
  }

  // The business's actual midnight-to-midnight day and work window, in
  // America/New_York — computed explicitly (lib/timezone.ts) rather than via
  // the server process's own local timezone, which may not be Eastern in
  // production. dayOfWeek is pure UTC calendar math, never derived from a
  // constructed instant's local getDay().
  const { year, month, day } = parseDateOnly(dateParam);
  const dayStart = zonedTimeToUtc(year, month, day, 0, 0, 0);
  const dayEnd = zonedTimeToUtc(year, month, day, 23, 59, 59);
  const workHours = workHoursFor(region, dayOfWeek);
  const workStart = zonedTimeToUtc(year, month, day, workHours.start, 0, 0);
  const workEnd = zonedTimeToUtc(year, month, day, workHours.end, 0, 0);

  try {
    const [existingEvents, personalBusy] = await Promise.all([
      listEvents(dayStart, dayEnd),
      listPersonalBusyEvents(dayStart, dayEnd),
    ]);
    const durationMin = durationMinOverride ?? VISITS[visit].durationMin;

    const slots = computeAvailableSlots({
      region,
      visitDurationMin: durationMin,
      sameRegionBufferMin: SAME_REGION_BUFFER_MIN[visit],
      dayStart: workStart,
      dayEnd: workEnd,
      existingEvents: existingEvents
        .filter((e) => e.region !== null)
        .map((e) => ({ region: e.region as Region, start: e.start, end: e.end })),
    });

    // Events whose region we couldn't detect (sloppy/legacy calendar titles,
    // e.g. "Pat") were previously dropped entirely here, so this endpoint
    // would happily offer a slot that directly overlaps one of them. The
    // /api/book recheck (isSlotStillFree) has no such blind spot — it treats
    // any overlapping event as a real conflict, since the doctor can't be in
    // two places regardless of whether we can parse which region an event
    // belongs to. That mismatch let this endpoint offer slots /api/book
    // would then reject with 409. Apply the same plain overlap check here
    // (no buffer, since we don't know a region to look one up for) so both
    // endpoints agree on what's actually bookable.
    const unknownRegionEvents = [
      ...existingEvents.filter((e) => e.region === null),
      ...personalBusy,
    ];
    const noHiddenConflict = (slotStart: Date) => {
      const slotEnd = new Date(slotStart.getTime() + durationMin * 60000);
      return !unknownRegionEvents.some((e) => slotStart.getTime() < e.end.getTime() && slotEnd.getTime() > e.start.getTime());
    };

    // Enforce the lead-time/buffer rule server-side, per slot start time — not
    // just in the UI, and not at day granularity (which would wrongly reject
    // an entire day just because part of it falls inside the buffer window).
    const minLeadDays = VISITS[visit].minLeadDays;
    const eligibleSlots = slots.filter((s) => {
      const fitsWeekendWindow =
        (dayOfWeek !== 0 && dayOfWeek !== 6) ||
        s.getTime() + durationMin * 60000 <= workEnd.getTime();
      return fitsWeekendWindow && leadDays(s) >= minLeadDays && noHiddenConflict(s);
    });

    return NextResponse.json({ slots: eligibleSlots.map((s) => s.toISOString()) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load availability." },
      { status: 500 }
    );
  }
}
