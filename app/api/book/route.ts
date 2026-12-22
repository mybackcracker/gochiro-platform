import { NextRequest, NextResponse } from "next/server";
import { createAppointment, isSlotStillFree } from "@/lib/googleCalendar";
import { completeBookedAppointment } from "@/lib/bookingCompletion";
import { giftLedgerConfigured, reserveGift, confirmGift, releaseGift, GiftRateLimitError } from "@/lib/giftLedger";
import { giftRateLimited, recordGiftFailure, resetGiftIp, giftRateLimitHeaders } from "@/lib/giftRateLimit";
import { normalizeGiftCode, normalizeGiftZip, giftVisitAllowed, type GiftVisit } from "@/lib/giftRedemption";
import { createGroupCheckoutLink } from "@/lib/squareCheckout";
import {
  VISITS,
  leadDays,
  visitTypesForLeadTime,
  isBusinessDay,
  isVisitAllowedOnDay,
  groupVisitDurationMin,
  isValidGroupVisitComposition,
  type VisitType,
  type GroupVisitComposition,
} from "@/lib/gochiro";
import type { Region } from "@/lib/scheduling";
import { dateStringInTimeZone, dayOfWeekFromDateString, parseDateOnly, zonedTimeToUtc } from "@/lib/timezone";

const VALID_REGIONS: Region[] = ["East", "West", "Central", "MainLine", "WestChester"];

interface BookRequestBody {
  region: Region;
  visit: VisitType;
  start: string; // ISO timestamp, must be one of the values returned by /api/slots
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  address: string;
  addressLine2?: string;
  addressCity: string;
  addressState: string;
  addressZip: string;
  giftCertificate?: { code: string; zip: string };
  // Group Visit only:
  newCount?: number;
  existingCount?: number;
}

export async function POST(req: NextRequest) {
  let body: BookRequestBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const {
    region,
    visit,
    start,
    firstName,
    lastName,
    phone,
    email,
    address,
    addressLine2,
    addressCity,
    addressState,
    addressZip,
    newCount,
    existingCount,
    giftCertificate,
  } = body;

  if (!region || !VALID_REGIONS.includes(region)) {
    return NextResponse.json({ error: "Missing or invalid region." }, { status: 400 });
  }
  if (!visit || !VISITS[visit]) {
    return NextResponse.json({ error: "Missing or invalid visit type." }, { status: 400 });
  }
  if (!start || isNaN(new Date(start).getTime())) {
    return NextResponse.json({ error: "Missing or invalid start time." }, { status: 400 });
  }
  if (
    !firstName?.trim() ||
    !lastName?.trim() ||
    !phone?.trim() ||
    !email?.trim() ||
    !address?.trim() ||
    !addressCity?.trim() ||
    !addressState?.trim() ||
    !addressZip?.trim()
  ) {
    return NextResponse.json({ error: "Missing patient contact information." }, { status: 400 });
  }

  // Group Visit: validate participant composition. Only the host's contact
  // info is collected — individual attendees are not identified during
  // booking (GROUP_VISIT_SPECIFICATION.md §8; the host relays the intake
  // link to new-patient attendees, see lib/bookingEmail.ts).
  let composition: GroupVisitComposition | null = null;
  if (visit === "group-visit") {
    composition = { newCount: Number(newCount), existingCount: Number(existingCount) };
    if (!isValidGroupVisitComposition(composition)) {
      return NextResponse.json({ error: "Missing or invalid Group Visit participant counts." }, { status: 400 });
    }
  }

  const startTime = new Date(start);

  // The business's calendar date, in America/New_York — not the server
  // process's own local timezone (see lib/timezone.ts). A late-evening
  // Eastern slot can fall on a different UTC calendar date, so reading this
  // back via startTime.getDate()/getMonth()/getFullYear() would pick up
  // whatever timezone the server happens to run in instead.
  const startDateStr = dateStringInTimeZone(startTime);
  if (!isBusinessDay(startDateStr)) {
    return NextResponse.json({ error: "That day is not available for booking." }, { status: 400 });
  }

  const dayOfWeek = dayOfWeekFromDateString(startDateStr);
  if (!isVisitAllowedOnDay(visit, dayOfWeek)) {
    return NextResponse.json({ error: "That visit type is not offered on this day." }, { status: 400 });
  }

  const limited = () => NextResponse.json({error: "Too many attempts. Try again later."}, {status: 429, headers: giftRateLimitHeaders});
  let gift: { code: string; zip: string; visit: GiftVisit } | undefined;
  if (giftCertificate !== undefined) {
    if (!giftLedgerConfigured()) return NextResponse.json({ error: "Online gift redemption is unavailable." }, { status: 503 });
    const code = normalizeGiftCode(giftCertificate?.code);
    const zip = normalizeGiftZip(giftCertificate?.zip);
    const rateZip = zip || "invalid";
    if (giftRateLimited(req.headers, rateZip)) return limited();
    if (!code || !zip || zip !== addressZip.trim() || addressState.trim().toUpperCase() !== "PA" ||
        !giftVisitAllowed(zip, visit, region, dayOfWeek)) {
      recordGiftFailure(req.headers, rateZip);
      return NextResponse.json({ error: "The certificate must be used for its covered weekday visit and service ZIP." }, { status: 400 });
    }
    gift = { code, zip, visit };
  }

  // Enforce weekend hours again at booking time so a crafted request cannot
  // bypass the slot endpoint.
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    const { year, month, day } = parseDateOnly(startDateStr);
    const startHour = 9;
    const premium = region === "Central" || region === "MainLine" || region === "WestChester";
    const endHour = dayOfWeek === 0 ? 13 : premium ? 12 : 13;
    const open = zonedTimeToUtc(year, month, day, startHour, 0, 0);
    const close = zonedTimeToUtc(year, month, day, endHour, 0, 0);
    const durationMin = composition ? groupVisitDurationMin(composition) : VISITS[visit].durationMin;
    const appointmentEnd = new Date(startTime.getTime() + durationMin * 60000);
    if (startTime < open || appointmentEnd > close) {
      return NextResponse.json({ error: "That time is outside weekend booking hours." }, { status: 400 });
    }
  }

  const days = leadDays(startTime);
  if (!visitTypesForLeadTime(days).includes(visit)) {
    return NextResponse.json(
      { error: `${VISITS[visit].label} is not offered for a date ${days.toFixed(1)} days out.` },
      { status: 400 }
    );
  }

  const durationMin = composition ? groupVisitDurationMin(composition) : VISITS[visit].durationMin;
  const endTime = new Date(startTime.getTime() + durationMin * 60000);

  let reservationId: string | undefined;
  try {
    // Recheck availability right before writing — closes the gap between
    // when the patient loaded the slot list and when they hit confirm.
    const stillFree = await isSlotStillFree(region, startTime, endTime);
    if (!stillFree) {
      return NextResponse.json(
        { error: "That slot was just taken. Please choose another time." },
        { status: 409 }
      );
    }

    const trimmedInput = {
      region,
      visit,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      addressLine2: addressLine2?.trim() || undefined,
      addressCity: addressCity.trim(),
      addressState: addressState.trim(),
      addressZip: addressZip.trim(),
    };

    // The ledger holds the credit atomically before any calendar write.
    // A network failure may mean a hold/write succeeded; do not release it
    // automatically or retry a potentially already-booked appointment.
    if (gift) {
      reservationId = crypto.randomUUID();
      if (!(await reserveGift({ ...gift, reservationId, start: startTime.toISOString() }))) {
        recordGiftFailure(req.headers, gift.zip);
        return NextResponse.json({ error: "This certificate has no available credit for this visit, or already has a reservation for this time. Contact us if you believe this is incorrect." }, { status: 422 });
      }
    }
    const event = await createAppointment({
      ...trimmedInput,
      visitLabel: VISITS[visit].label,
      start: startTime,
      end: endTime,
      groupComposition: composition ?? undefined,
      giftReservationId: reservationId,
    }).catch(async (error: unknown) => {
      const status = (error as {response?: {status?: number}})?.response?.status;
      if (reservationId && typeof status === "number" && status >= 400 && status < 500 && ![408,409,429].includes(status)) {
        await releaseGift(reservationId);
        reservationId = undefined;
      }
      throw error;
    });
    if (gift) resetGiftIp(req.headers);

    if (reservationId) {
      try {
        await confirmGift(reservationId);
      } catch {
        // Held credits still count against the balance. Reconcile the
        // reservation with the private calendar entry before restoring it.
        console.error("Gift reservation needs reconciliation:", reservationId);
      }
    }

    // Group Visit payment is optional at booking time, but when Square is
    // configured we create one dynamic hosted checkout for the exact server-
    // calculated total. A Square failure never invalidates an appointment
    // that was already written to the calendar.
    let groupPaymentLink: string | undefined;
    if (composition) {
      try {
        const checkout = await createGroupCheckoutLink({
          region,
          dateISO: startDateStr,
          composition,
          buyerEmail: trimmedInput.email,
          idempotencyKey: `group-${event.id ?? crypto.randomUUID()}`,
        });
        groupPaymentLink = checkout.url;
      } catch (error) {
        console.error(
          "Square Group Visit checkout-link creation failed.",
          error instanceof Error ? error.message : "Unknown Square error.",
        );
      }
    }

    // The appointment is already booked at this point — email delivery is a
    // bonus, not a gate. sendBookingEmails/sendGroupBookingEmails swallow
    // their own per-email failures (logged, not thrown), and this catch is
    // defense-in-depth on top of that, so nothing here can turn a successful
    // booking into an error response for the patient.
    await completeBookedAppointment(
      event.id ?? undefined,
      { ...trimmedInput, start: startTime, prepaid: Boolean(reservationId) },
      composition
        ? {
          ...trimmedInput,
          start: startTime,
          composition,
          paymentLink: groupPaymentLink,
        }
        : undefined,
    );

    return NextResponse.json({ success: true, paymentLink: groupPaymentLink });
  } catch (error) {
    if (error instanceof GiftRateLimitError) return limited();
    if (reservationId) {
      console.error("Gift booking outcome needs reconciliation:", reservationId);
      return NextResponse.json({ error: "We could not confirm the booking outcome. Please contact us before trying to book again; your credit may be reserved." }, { status: 503 });
    }
    return NextResponse.json({ error: "Unable to complete booking. Please try again." }, { status: 500 });
  }
}
