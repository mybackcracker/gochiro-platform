"use client";

import { useState } from "react";
import { giftQuote } from "@/lib/giftCertificates";

const primary = "block w-full rounded-xl bg-accent px-5 py-4 text-center font-bold text-white transition-colors hover:bg-navy focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2";

export default function GiftPurchase({ purchaseReady }: { purchaseReady: boolean }) {
  const [zip, setZip] = useState("");
  const quote = giftQuote(zip);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function checkout() {
    if (!quote || busy || !purchaseReady) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/gift/checkout", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({zip: quote.zip})});
      const result = await response.json();
      if (!response.ok || typeof result.url !== "string") throw new Error(result.error || "Could not open checkout.");
      window.location.assign(result.url);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not open checkout.");
      setBusy(false);
    }
  }
  const complete = zip.length === 5;
  return (
    <div className="rounded-2xl border border-line bg-white p-5 shadow-[0_24px_60px_-32px_rgba(16,38,56,0.35)] sm:p-8">
      <h2 className="font-heading text-2xl font-bold text-navy">Purchase a gift certificate</h2>
      <label className="mt-6 block font-semibold text-ink" htmlFor="gift-zip">Recipient’s service ZIP code</label>
      <p id="zip-help" className="mt-1 text-sm text-muted">Where will they receive their home visit?</p>
      <input
        id="gift-zip"
        type="text"
        value={zip}
        disabled={busy}
        onChange={e => setZip(e.target.value.replace(/\D/g, "").slice(0, 5))}
        inputMode="numeric"
        autoComplete="off"
        placeholder="Enter 5-digit ZIP"
        aria-describedby="zip-help"
        className="mt-3 w-full rounded-xl border border-line px-4 py-4 text-lg text-ink placeholder:text-muted"
      />
      <a href="https://tools.usps.com/zip-code-lookup.htm" target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-semibold text-accent underline">Find a ZIP code</a>
      <div className="mt-6 border-t border-line pt-6" aria-live="polite">
        {quote ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-muted">New patient · Weekday home visit</p>
                <p className="mt-1 text-sm text-ink">Service ZIP: {quote.zip} · {quote.tier === "premium" ? "Extended service area" : "Standard service area"}</p>
              </div>
              <p className="font-heading text-4xl font-extrabold text-navy">${quote.price}</p>
            </div>
            {purchaseReady ? (
              <>
                <p className="mt-5 text-sm leading-relaxed text-muted">Pricing is based on the service location, not the level of clinical care. Pay securely through Square.</p>
                <button disabled={busy} className={primary + " mt-4 disabled:opacity-50"} onClick={checkout}>{busy ? "Opening Square…" : "Purchase securely with Square"}</button>
                {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
                <p className="mt-3 text-sm leading-relaxed text-muted">After checkout, personalize your certificate and have it emailed to the recipient or to yourself to print and give in person.</p>
                <p className="mt-2 text-center text-xs text-muted">One visit. No appointment or medical information required to buy.</p>
              </>
            ) : (
              <>
                <p className="mt-5 text-sm leading-relaxed text-muted">Online gift certificate purchases are not available yet.</p>
              </>
            )}
          </>
        ) : complete ? (
          <>
            <p className="font-semibold text-navy">This ZIP is outside our regular online booking area.</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">Please contact us to confirm service availability and the price before purchasing a certificate.</p>
            <a className={primary + " mt-4"} href="sms:+16104940412">Request a quote by text</a>
            <p className="mt-3 text-sm text-muted">Or call <a className="font-semibold underline" href="tel:+16104940412">610-494-0412</a> or <a className="font-semibold underline" href="/contact">contact us online</a>.</p>
          </>
        ) : (
          <p className="text-sm text-muted">Enter a five-digit ZIP code to see your gift price.</p>
        )}
      </div>
    </div>
  );
}
