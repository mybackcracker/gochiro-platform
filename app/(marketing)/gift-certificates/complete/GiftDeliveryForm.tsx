"use client";
import { useEffect, useState, type FormEvent } from "react";

const inputClass = "mt-2 w-full rounded-xl border border-line px-4 py-3 text-ink";
const buttonClass = "mt-5 block w-full rounded-xl bg-accent px-4 py-3 font-bold text-white disabled:opacity-50";
export default function GiftDeliveryForm({orderId}: {orderId: string}) {
  const [verified, setVerified] = useState<{zip: string; amount: number} | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const [recipient, setRecipient] = useState("");
  const [purchaser, setPurchaser] = useState("");
  const [destination, setDestination] = useState<"buyer" | "recipient">("buyer");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/gift/complete" + (orderId ? "?order_id=" + encodeURIComponent(orderId) : ""), {cache: "no-store", signal: controller.signal})
      .then(async res => {
        const data = await res.json();
        if (!res.ok || !data.verified) throw Error(data.error || "Unable to verify payment.");
        setVerified(data);
      })
      .catch(err => { if (!controller.signal.aborted) setError(err.message || "Unable to verify payment."); });
    return () => controller.abort();
  }, [orderId, attempt]);
  async function deliver(e: FormEvent) {
    e.preventDefault();
    if (busy || sent) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/gift/complete", {
        method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({orderId, recipient, purchaser, destination, email}),
      });
      const data = await res.json();
      if (!res.ok || !data.sent) throw Error(data.error || "Unable to deliver your certificate.");
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to deliver your certificate.");
    } finally { setBusy(false); }
  }
  if (sent) return <div className="mt-6 rounded-2xl border border-line bg-white p-6" role="status">
    <h2 className="text-xl font-bold text-navy">Your gift certificate has been sent.</h2>
    <p className="mt-3 text-muted">Check the selected inbox, including spam or junk. The certificate includes everything needed to schedule the prepaid weekday visit online.</p>
  </div>;
  return <div className="mt-6 rounded-2xl border border-line bg-white p-5 sm:p-8">
    {!verified ? <div role="status">
      {error ? <><p className="text-ink">{error}</p><button className={buttonClass} onClick={() => {setError("");setAttempt(a => a+1);}}>Check payment again</button></> : <p>Verifying your payment with Square…</p>}
    </div> : <form onSubmit={deliver}>
      <p className="font-semibold text-navy">Payment verified · ${verified.amount} · Service ZIP {verified.zip}</p>
      <label className="mt-6 block font-semibold">Recipient’s name<input required maxLength={100} disabled={busy} className={inputClass} value={recipient} onChange={e => setRecipient(e.target.value)} autoComplete="off" /></label>
      <label className="mt-5 block font-semibold">Your name (optional)<input maxLength={100} disabled={busy} className={inputClass} value={purchaser} onChange={e => setPurchaser(e.target.value)} autoComplete="name" /></label>
      <fieldset className="mt-6" disabled={busy}>
        <legend className="font-semibold">Where should we send the certificate?</legend>
        <label className="mt-3 flex gap-2 items-center"><input type="radio" name="destination" checked={destination === "buyer"} onChange={() => {setDestination("buyer");setEmail("");}} /> Email it to me</label>
        <label className="mt-3 flex gap-2 items-center"><input type="radio" name="destination" checked={destination === "recipient"} onChange={() => {setDestination("recipient");setEmail("");}} /> Email it directly to the recipient</label>
      </fieldset>
      <label className="mt-5 block font-semibold">{destination === "buyer" ? "Your email address" : "Recipient’s email address"}<input type="email" required maxLength={254} disabled={busy} className={inputClass} value={email} onChange={e => setEmail(e.target.value)} autoComplete={destination === "buyer" ? "email" : "off"} /></label>
      <p className="mt-3 text-sm text-muted">Please check the email address carefully. The certificate can be printed or forwarded.</p>
      {destination === "recipient" && <label className="mt-4 flex gap-2 text-sm"><input type="checkbox" required disabled={busy} /> I confirm the recipient may receive this gift certificate by email.</label>}
      {error && <p className="mt-4 text-sm text-red-700" role="alert">{error}</p>}
      <button type="submit" className={buttonClass} disabled={busy}>{busy ? "Sending certificate…" : "Email my gift certificate"}</button>
    </form>}
  </div>;
}
