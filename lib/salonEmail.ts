import "next/dist/compiled/server-only";
import { createHmac } from "node:crypto";
import { sendEmail } from "./gmail";
import { BOOKING_NOTIFICATION_EMAIL, PUBLIC_CONTACT_EMAIL } from "./gochiro";
import { issueIntakeLink } from "./intakeIssuance";
import { getSalonStore } from "./salonGoogleTransport";
import { salonIntakeReady } from "./salonRegistration";
import { confirmation, freezeRate, SALON, SalonRuleError, type SalonEmail } from "./salonRules.mjs";

const claimWindow = 5 * 60 * 1000;

export async function deliverSalonEmails(requestId: string) {
  const store = getSalonStore();
  const now = Date.now();
  const jobs = await store.transaction(state =>
    state.rows.find(row => row.requestId === requestId)?.mail?.filter(job => job.status === "queued").map(job => job.id) ?? []
  );

  for (const id of jobs) {
    const claim = Date.now();
    const delivery = await store.transaction(state => {
      freezeRate(state, now);
      const row = state.rows.find(item => item.requestId === requestId);
      const job = row?.mail?.find(item => item.id === id);
      if (!row || !job || job.status !== "queued") return null;
      if (job.stage !== row.status) {
        job.status = "superseded";
        return null;
      }
      job.status = "sending";
      job.claimedAt = claim;
      return { row, job };
    });
    if (!delivery) continue;

    const { row, job } = delivery;
    let deliveryStatus: SalonEmail["status"] = "review";
    try {
      let intakeLink: string | undefined;
      if (job.recipient === "patient" && row.kind === "first" && row.status === "confirmed") {
        if (!salonIntakeReady() || !row.intakeReference || Date.now() >= Date.parse(SALON.start)) {
          throw new Error("Secure intake is unavailable.");
        }
        const rawToken = createHmac("sha256", process.env.GOCHIRO_SALON_ROSTER_KEY!)
          .update("salon-intake-token\0").update(job.id).digest("base64url");
        intakeLink = (await issueIntakeLink(row.intakeReference, new Date(SALON.start), {
          generateToken: () => rawToken,
          reuseMatchingAuthorization: true,
        })) ?? undefined;
        if (!intakeLink) throw new Error("Secure intake issuance needs review.");
      }

      const message = job.recipient === "practice" ? {
        subject: "Lux and Roses Group Visit — registration activity",
        text: "A registration has been received. Open the clinician roster to review it.\n" +
          "https://www.gochiromobile.com/lux-roses/clinician",
      } : confirmation(row, intakeLink);
      const to = job.recipient === "practice" ? BOOKING_NOTIFICATION_EMAIL : row.email;
      await sendEmail({
        ...message,
        to,
        fromName: "Go Chiro Mobile",
        fromAddress: PUBLIC_CONTACT_EMAIL,
        messageId: salonMessageId(job.id),
        html: '<div style="white-space:pre-wrap">' + escapeHtml(message.text) + "</div>",
      });
      deliveryStatus = "sent";
    } catch {
      // A network failure can leave Gmail delivery indeterminate. Retrying
      // blindly could send duplicates or issue another intake authorization.
      console.error("A salon email needs staff review.");
    }

    await store.transaction(state => {
      const current = state.rows.find(item => item.requestId === requestId)?.mail?.find(item => item.id === id);
      if (current?.status === "sending" && current.claimedAt === claim) {
        current.status = deliveryStatus;
      }
    });
  }
}

export async function reconcileSalonEmail(requestId: string, jobId: string, action: "mark-sent" | "retry-unsent") {
  const store = getSalonStore();
  const now = Date.now();
  await store.transaction(state => {
    const row = state.rows.find(item => item.requestId === requestId);
    const job = row?.mail?.find(item => item.id === jobId);
    if (!row || !job || !(job.status === "review" ||
        (job.status === "sending" && (job.claimedAt ?? now) + claimWindow <= now))) {
      throw new SalonRuleError("This email is not ready for review.");
    }
    job.status = action === "mark-sent" ? "sent" : job.stage === row.status ? "queued" : "superseded";
  });
}

function salonMessageId(id: string) {
  return "lux-roses." + id + "@gochiromobile.com";
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
