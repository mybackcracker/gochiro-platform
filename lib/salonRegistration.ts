import "next/dist/compiled/server-only";
import { createHmac, randomUUID } from "node:crypto";
import { getSalonStore, salonEnabled } from "./salonGoogleTransport";
import {
  addRegistration, approveRegistration, emptyRoster, freezeRate, SALON, salonPricing,
  SalonRuleError, withdrawRegistration, type SalonRegistration, type SalonRoster,
} from "./salonRules.mjs";

export function salonIntakeReady() {
  return process.env.GOCHIRO_SALON_INTAKE_VERIFIED === "true" &&
    process.env.GOCHIRO_INTAKE_LINKS_ENABLED === "true" &&
    Boolean(process.env.GOCHIRO_INTAKE_AUTH_SPREADSHEET_ID && process.env.GOCHIRO_INTAKE_BASE_URL);
}

export async function readSalonPricing() {
  const now = Date.now();
  const fallback = salonPricing(emptyRoster(), now);
  try {
    if (salonEnabled() && !fallback.closed) {
      const { state } = await getSalonStore().read();
      return { ...salonPricing(state, now), firstAvailable: salonIntakeReady() };
    }
  } catch {
    console.error("Salon pricing could not be loaded.");
  }
  return {
    ...fallback,
    returning: fallback.late ? null : fallback.returning,
    closed: true,
    firstAvailable: false,
  };
}

export async function registerForSalon(
  input: unknown,
  clientAddress: string,
  quotedFee: unknown,
) {
  const store = getSalonStore();
  const patientJobId = randomUUID();
  const practiceJobId = randomUUID();
  const fingerprint = createHmac("sha256", process.env.GOCHIRO_SALON_ROSTER_KEY!)
    .update("registration-rate-limit\0").update(clientAddress).digest("base64url");

  return store.transaction(state => {
    const now = Date.now();
    const previousLength = state.rows.length;
    const row = addRegistration(state, input, now);
    if (state.rows.length > previousLength) {
      if (row.kind === "first" && !salonIntakeReady()) {
        throw new SalonRuleError("Please contact us to request a first-time visit.");
      }
      if (typeof quotedFee !== "number" || quotedFee < row.fee) {
        throw new SalonRuleError("Pricing has changed. Refresh this page to review it before submitting.");
      }
      recordSubmission(state, fingerprint, now);
      row.intakeReference = "salon-" + patientJobId;
      row.mail = [
        { id: patientJobId, recipient: "patient", stage: row.status, status: "queued" },
        { id: practiceJobId, recipient: "practice", stage: row.status, status: "queued" },
      ];
    }
    return { requestId: row.requestId, status: row.status, fee: row.fee, late: row.late };
  });
}

function recordSubmission(state: SalonRoster, fingerprint: string, now: number) {
  const dayAgo = now - 24 * 60 * 60 * 1000;
  const submissions = (state.submissions ?? []).filter(item => item.time > dayAgo);
  if (submissions.filter(item => item.fingerprint === fingerprint).length >= SALON.capacity) {
    throw new SalonRuleError("Please contact us to register additional participants.");
  }
  state.submissions = [...submissions, { fingerprint, time: now }];
}

export async function listSalonRegistrations() {
  const { state } = await getSalonStore().read();
  freezeRate(state, Date.now());
  return state.rows;
}

export async function decideSalonRegistration(
  requestId: string,
  action: "approve" | "decline" | "cancel",
  minutes?: number,
) {
  const store = getSalonStore();
  const jobId = randomUUID();
  return store.transaction(state => {
    const now = Date.now();
    const old = state.rows.find(row => row.requestId === requestId);
    if (!old) throw new SalonRuleError("Request not found.");
    if (action === "approve" && old.kind === "first" && !salonIntakeReady()) {
      throw new SalonRuleError("Secure first-time intake is unavailable.");
    }
    if (old.mail?.some(job => job.recipient === "patient" && job.status === "sending" &&
        (job.claimedAt ?? now) + 5 * 60 * 1000 > now)) {
      throw new SalonRuleError("A patient email is sending. Please try again shortly.");
    }
    const oldStatus = old.status;
    const row = action === "approve" ? approveRegistration(state, requestId, now, minutes) :
      withdrawRegistration(state, requestId, now, action === "cancel" ? "cancelled" : "declined");
    if (row.status !== oldStatus) enqueueStatusEmail(row, jobId);
    return row.status;
  });
}

function enqueueStatusEmail(row: SalonRegistration, id: string) {
  row.mail ??= [];
  for (const job of row.mail) {
    if (job.status === "queued") job.status = "superseded";
  }
  row.mail.push({ id, recipient: "patient", stage: row.status, status: "queued" });
}
