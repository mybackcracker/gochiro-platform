import "next/dist/compiled/server-only";
import { sendEmail } from "../gmail";
import { BUSINESS_NAME, PUBLIC_CONTACT_EMAIL } from "../gochiro";
import { certificateHtml, escapeHtml } from "./certificate";
import type { GiftRecord } from "./model";

export async function sendGiftEmail(record: GiftRecord, url: string) {
  await sendEmail({ to: record.purchaserEmail, toName: record.purchaserName,
    fromName: BUSINESS_NAME, fromAddress: PUBLIC_CONTACT_EMAIL, subject: "Your Go Chiro Mobile gift certificate",
    text: `Hello ${record.purchaserName},\n\nYour gift certificate is ready.\nCertificate: ${record.certificateNumber}\n${record.quote.visitLabel} — ${record.quote.region} — Weekday only\n\nPrint or save as PDF: ${url}\n\nYou can forward this email to the recipient. Call or text 610-494-0412 to arrange a visit. Do not pay again through the ordinary scheduler.`,
    html: certificateHtml(record).replace("<footer>", `<p><a href="${escapeHtml(url)}">Open your printable certificate</a>. You can print, save as PDF, or forward this email.</p><footer>`),
  });
}
