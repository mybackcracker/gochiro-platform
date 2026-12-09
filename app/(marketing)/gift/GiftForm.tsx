"use client";

import { useRef, useState } from "react";
import { giftDayLabel, giftPrice, type GiftSelection } from "@/lib/giftPricing";
import { BUSINESS_PHONE } from "@/lib/gochiro";

const fieldClass = "mt-2 w-full rounded-lg border border-line bg-white px-3 py-2.5 font-normal text-ink";
const buttonClass = "inline-flex min-h-11 items-center justify-center rounded-lg bg-navy px-5 py-2.5 font-bold text-white disabled:opacity-50";
const initialSelection: GiftSelection = { zip: "", count: 0, newCount: 0, day: "weekday" };

export default function GiftForm({ squareEnabled }: { squareEnabled: boolean }) {
  const [selection, setSelection] = useState(initialSelection);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const attempt = useRef<string | null>(null);
  const coverage = giftPrice({ ...selection, count: 1, newCount: 1 });
  const covered = coverage.status === "priced";
  const showQuote = selection.zip.length === 5 && !covered;
  const price = giftPrice(selection);
  const visit = selection.count === 1 ? "House Call for One" : selection.count === 2 ? "House Call for Two" : "Small-Group Visit";
  const message = [
    `Hi, I'd like to buy a Go Chiro Mobile gift certificate.`,
    `ZIP: ${selection.zip || "unsure"}.`,
    selection.count ? `Weekday visit for ${selection.count} new patient(s).` : "",
    "Can you confirm the price and payment options?",
  ].filter(Boolean).join(" ");
  const textLink = `sms:+16104940412?body=${encodeURIComponent(message)}`;

  function update(change: Partial<GiftSelection>) {
    setSelection({ ...selection, ...change });
    setError("");
    attempt.current = null;
  }

  async function checkout() {
    if (busy || price.status !== "priced") return;
    setBusy(true);
    setError("");
    try {
      attempt.current ??= crypto.randomUUID();
      const response = await fetch("/api/gift-checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selection, attempt: attempt.current }),
      });
      const result = await response.json();
      if (!response.ok || typeof result.url !== "string") {
        setError(result.error || "Checkout is unavailable. Please text us to arrange payment.");
        return;
      }
      window.location.assign(result.url);
    } catch {
      setError("Checkout is unavailable. Try again or text us to arrange payment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-white p-5 sm:p-8">
      <h2 className="text-2xl font-extrabold text-ink">Choose a gift visit</h2>
      <p className="mt-2 text-sm text-muted">Weekday visits for people new to Go Chiro Mobile.</p>
      <fieldset disabled={busy} className="mt-5 grid gap-5 sm:grid-cols-2">
        <label className="font-semibold sm:col-span-2">
          Enter the ZIP code where the visit will take place to see pricing
          <input className={fieldClass} value={selection.zip} inputMode="numeric" autoComplete="postal-code"
            maxLength={5}
            onChange={(event) => update({ zip: event.target.value.replace(/\D/g, "") })} />
        </label>
        {covered && (
          <label className="font-semibold sm:col-span-2">
            Who is the gift for?
            <select className={fieldClass} value={Math.min(selection.count, 3)}
              onChange={(event) => {
                const count = Number(event.target.value);
                update({ count, newCount: count });
              }}>
              <option value={0}>Choose a visit</option>
              <option value={1}>One person</option>
              <option value={2}>Two people</option>
              <option value={3}>Group visit</option>
            </select>
          </label>
        )}
        {covered && selection.count >= 3 && (
          <label className="font-semibold">
            People at the same address
            <select className={fieldClass} value={selection.count}
              onChange={(event) => {
                const count = Number(event.target.value);
                update({ count, newCount: count });
              }}>
              {[3, 4, 5, 6].map((count) => <option key={count}>{count}</option>)}
            </select>
          </label>
        )}
        {covered && selection.count > 1 && (
          <p className="text-sm text-muted sm:col-span-2">
            Everyone receiving care must be new to Go Chiro Mobile. Two-person and small-group visits take place at one address and are designed for routine care and wellness. For an injury or a significant new complaint, ask about an individual visit.
          </p>
        )}
      </fieldset>

      <div aria-live="polite">
        {(showQuote || price.status === "priced") && (
          <div className="mt-6 rounded-xl bg-cream p-5">
            {price.status === "priced" ? (
              <>
                <p className="text-2xl font-extrabold text-ink">${price.amount} total</p>
                <p className="mt-2 text-muted">{visit} · {giftDayLabel(price.day)} · ZIP {selection.zip}</p>
                <p className="mt-2 text-sm text-muted">This covers the visit shown above. The recipient schedules separately. After paying, text us to get the certificate.</p>
                {squareEnabled && (
                  <button type="button" onClick={checkout} disabled={busy} className={`${buttonClass} mt-4`}>
                    {busy ? "Opening Square…" : "Pay with Square"}
                  </button>
                )}
              </>
            ) : (
              <p className="font-semibold text-ink">
                Please text us to confirm whether we can visit this location.
              </p>
            )}
            {error && <p role="alert" className="mt-3 text-sm font-semibold text-red-800">{error}</p>}
            <p className="mt-3">
              <a href={textLink} className="font-bold text-navy underline">{price.status === "priced" ? (squareEnabled ? "Text for Venmo or help" : "Text to arrange payment") : "Text for a gift quote"}</a>
            </p>
          </div>
        )}
      </div>

      <p className="mt-5 text-sm text-muted">
        Questions or unsure of the ZIP? Text <a href={textLink} className="font-bold text-navy underline">{BUSINESS_PHONE}</a>.
      </p>
    </div>
  );
}
