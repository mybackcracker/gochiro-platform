"use client";

import { useRef, useState, type FormEvent } from "react";
import { GIFT_TERMS, GIFT_VISITS, giftQuote, regionLabel, type GiftVisit } from "@/lib/gifts/catalog";
import { findRegion, VISITS } from "@/lib/gochiro";

const field = "mt-2 min-h-12 w-full rounded-xl border border-line bg-white px-3 py-3 text-ink";
export default function GiftForm({ enabled, policyApproved }: { enabled: boolean; policyApproved: boolean }) {
  const [zip, setZip] = useState("");
  const [patient, setPatient] = useState("");
  const [visit, setVisit] = useState<GiftVisit | "">("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const attempt = useRef<string | null>(null);
  const region = findRegion(zip), quote = giftQuote(zip, visit);
  function reset() { attempt.current = null; setError(""); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!enabled || !quote || busy) return;
    const form = new FormData(event.currentTarget);
    attempt.current ||= crypto.randomUUID();
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/gifts/checkout", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attempt: attempt.current, zip, visit, purchaserName: form.get("purchaserName"), purchaserEmail: form.get("purchaserEmail"),
          recipientName: form.get("recipientName") || "", acceptTerms: form.get("terms") === "on", carePlanEligible: form.get("eligible") === "on" }) });
      const data = await response.json();
      if (!response.ok || !data.url) throw new Error(data.error || "Checkout is unavailable.");
      window.location.assign(data.url);
    } catch (e) { setError(e instanceof Error ? e.message : "Checkout is unavailable. Please contact us."); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} onChange={reset} className="rounded-3xl border border-line bg-white p-6 shadow-sm sm:p-8">
    <h2 className="text-2xl font-extrabold text-navy">Choose your gift</h2>
    {!enabled && <p className="mt-3 rounded-lg bg-cream p-3 text-sm">Preview for review. Online purchases are not open yet.</p>}
    <fieldset disabled={busy} className="mt-6 grid gap-5">
      <label className="font-semibold">Recipient’s home-visit ZIP code<input className={field} inputMode="numeric" autoComplete="off" maxLength={5} required pattern="[0-9]{5}" value={zip}
        onChange={e => { setZip(e.target.value.replace(/\D/g, "")); setPatient(""); setVisit(""); }} /></label>
      {zip.length === 5 && !region && <p role="status" className="rounded-xl bg-cream p-4">This location needs an individual quote. <a href="sms:+16104940412" className="font-bold underline">Text 610-494-0412</a> before purchasing.</p>}
      {region && <><p className="text-sm text-muted">Service region: <strong>{regionLabel(region)}</strong></p>
        <label className="font-semibold">Has the recipient visited Go Chiro Mobile before?<select required className={field} value={patient} onChange={e => { setPatient(e.target.value); setVisit(e.target.value === "new" ? "new-patient" : ""); }}>
          <option value="">Choose one</option><option value="new">No — new patient</option><option value="existing">Yes — existing patient</option></select></label>
        {patient === "existing" && <label className="font-semibold">Visit type<select required className={field} value={visit} onChange={e => setVisit(e.target.value as GiftVisit)}>
          <option value="">Choose a visit</option>{GIFT_VISITS.filter(v => v !== "new-patient").map(v => <option key={v} value={v}>{VISITS[v].label} — ${giftQuote(zip, v)!.amountCents / 100}</option>)}</select></label>}
      </>}
      {quote && <><div className="rounded-2xl bg-cream p-5" aria-live="polite"><p className="text-3xl font-extrabold">${quote.amountCents / 100}</p>
        <p className="mt-2 font-semibold">{quote.visitLabel}</p><p className="mt-1 text-sm">{regionLabel(quote.region)} · Weekday appointments only</p>
        <p className="mt-2 text-sm text-muted">Includes travel within this region. The recipient schedules separately; no date is selected or reserved now.</p></div>
        {visit === "maintenance" && <p className="text-sm text-muted">For existing patients seeking routine care, without a significant new concern requiring additional evaluation.</p>}
        {visit === "care-plan" && <label className="flex gap-3 text-sm"><input name="eligible" type="checkbox" required className="mt-1" />I confirm the recipient is an existing patient with an established care plan.</label>}
        <label className="font-semibold">Your name<input className={field} name="purchaserName" autoComplete="name" maxLength={100} required /></label>
        <label className="font-semibold">Your email<input className={field} name="purchaserEmail" type="email" autoComplete="email" maxLength={254} required /><span className="mt-1 block text-sm font-normal text-muted">We’ll send the printable certificate here for you to give or forward.</span></label>
        <label className="font-semibold">Recipient’s name <span className="font-normal text-muted">(optional)</span><input className={field} name="recipientName" autoComplete="off" maxLength={100} /></label>
        <details className="rounded-xl border border-line p-4"><summary className="cursor-pointer font-semibold">{policyApproved ? "Gift certificate terms" : "Proposed terms — for review"}</summary><div className="mt-3 space-y-3 text-sm leading-relaxed text-muted">{GIFT_TERMS.map(t => <p key={t}>{t}</p>)}</div></details>
        <label className="flex gap-3 text-sm"><input name="terms" type="checkbox" required className="mt-1" />I have reviewed the visit, price, weekday coverage, and gift certificate terms.</label>
        <button disabled={!enabled || busy} className="min-h-12 rounded-xl bg-navy px-5 py-3 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Opening secure checkout…" : `Continue to Square — $${quote.amountCents / 100}`}</button>
      </>}
    </fieldset>{error && <p role="alert" className="mt-4 text-sm text-red-800">{error}</p>}
    <p className="mt-5 text-sm text-muted">Questions? <a href="sms:+16104940412" className="font-semibold text-accent underline">Text 610-494-0412</a>.</p>
  </form>;
}
