"use client";

import { useRef, useState, type FormEvent } from "react";
import { GIFT_DAYS, giftDayLabel, giftPrice, type GiftSelection } from "@/lib/giftPricing";
import { BUSINESS_PHONE } from "@/lib/gochiro";

const fieldClass = "mt-2 w-full rounded-lg border border-line bg-white px-3 py-2.5 font-normal text-ink";
const buttonClass = "inline-flex min-h-11 items-center justify-center rounded-lg bg-navy px-5 py-2.5 font-bold text-white disabled:opacity-50";
const initialSelection: GiftSelection = { zip: "", count: 1, newCount: null, day: "" };

export default function GiftForm({ squareEnabled }: { squareEnabled: boolean }) {
  const [selection, setSelection] = useState(initialSelection);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const attempt = useRef<string | null>(null);
  const price = giftPrice(selection);
  const visit = selection.count === 1 ? "House Call for One" : selection.count === 2 ? "House Call for Two" : "Small-Group Visit";
  const message = [
    `Hi, I'd like to buy a Go Chiro Mobile gift certificate for a ${visit}.`,
    `ZIP: ${selection.zip || "unsure"}.`,
    `People: ${selection.count}.`,
    `New to the practice: ${selection.newCount ?? "unsure"}.`,
    `Visit day: ${selection.day ? giftDayLabel(selection.day) : "unsure"}.`,
    "Can you confirm the price and payment options?",
  ].join(" ");
  const textLink = `sms:+16104940412?body=${encodeURIComponent(message)}`;

  function update(change: Partial<GiftSelection>) {
    setSelection({ ...selection, ...change });
    setSubmitted(false);
    setError("");
    attempt.current = null;
  }

  function showPrice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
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
      <form onSubmit={showPrice} className="mt-5">
        <fieldset disabled={busy} className="grid gap-5 sm:grid-cols-2">
          <label className="font-semibold">
            Gift visit
            <select className={fieldClass} value={Math.min(selection.count, 3)}
              onChange={(event) => update({ count: Number(event.target.value), newCount: null })}>
              <option value={1}>House Call for One</option>
              <option value={2}>House Call for Two</option>
              <option value={3}>Small-Group Visit</option>
            </select>
          </label>
          <label className="font-semibold">
            ZIP code where we’ll visit
            <input className={fieldClass} value={selection.zip} inputMode="numeric" autoComplete="postal-code"
              pattern="[0-9]{5}" maxLength={5} required
              onChange={(event) => update({ zip: event.target.value.replace(/\D/g, "") })} />
          </label>
          {selection.count >= 3 && (
            <label className="font-semibold">
              People at the same address
              <select className={fieldClass} value={selection.count}
                onChange={(event) => update({ count: Number(event.target.value), newCount: null })}>
                {[3, 4, 5, 6].map((count) => <option key={count}>{count}</option>)}
              </select>
            </label>
          )}
          <label className="font-semibold">
            {selection.count === 1 ? "Have they visited us in the past 12 months?" : "How many are new to Go Chiro Mobile?"}
            <select className={fieldClass} value={selection.newCount ?? ""}
              onChange={(event) => update({ newCount: event.target.value === "" ? null : Number(event.target.value) })}>
              <option value="">I’m not sure</option>
              {Array.from({ length: selection.count + 1 }, (_, count) => (
                <option key={count} value={count}>
                  {selection.count > 1 ? count : count === 0 ? "Returning patient" : "First visit or more than 12 months ago"}
                </option>
              ))}
            </select>
          </label>
          <label className="font-semibold">
            Day the gift should cover
            <select className={fieldClass} value={selection.day}
              onChange={(event) => update({ day: event.target.value as GiftSelection["day"] })}>
              <option value="">I’m not sure</option>
              {GIFT_DAYS.map((day) => <option key={day} value={day}>{giftDayLabel(day)}</option>)}
            </select>
          </label>
          {selection.count > 1 && (
            <p className="text-sm text-muted sm:col-span-2">
              Two-person and small-group visits take place at one address and are designed for routine care and wellness. For an injury or a significant new complaint, ask about an individual visit.
            </p>
          )}
          <div className="sm:col-span-2">
            <button type="submit" className={buttonClass}>See the visit price</button>
          </div>
        </fieldset>
      </form>

      <div aria-live="polite">
        {submitted && (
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
                {price.status === "outside-pa"
                  ? "Please text us to confirm whether we can visit this location."
                  : "Text us for a confirmed price before paying."}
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
