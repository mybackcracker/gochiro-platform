"use client";
import { useState } from "react";
import type { GiftRecord } from "@/lib/gifts/model";

const input = "mt-2 min-h-12 w-full rounded-lg border border-line bg-white px-3 py-2";
const button = "min-h-12 rounded-lg bg-navy px-4 py-2 font-bold text-white disabled:opacity-50";
export default function GiftManager() {
  const [token, setToken] = useState(""), [number, setNumber] = useState("");
  const [record, setRecord] = useState<GiftRecord | null>(null), [url, setUrl] = useState<string | null>(null);
  const [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState(""), [delivered, setDelivered] = useState(false);
  const [name, setName] = useState(""), [zip, setZip] = useState(""), [eligible, setEligible] = useState(false);
  const [mailboxChecked, setMailboxChecked] = useState(false);
  async function act(action: string, extra: object = {}) {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/gifts/admin", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, certificateNumber: number, ...extra }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setRecord(data.record); setUrl(data.printableUrl); setDelivered(false);
      setMessage("Record verified and updated.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Request failed."); setRecord(null); setUrl(null); }
    finally { setBusy(false); }
  }
  return <div className="mt-6 space-y-5">
    <p className="text-sm text-muted">Private practice use. Keep certificate records separate from clinical records. Access key stays in this tab’s memory.</p>
    <label className="block font-semibold">Access key<input type="password" autoComplete="off" className={input} value={token} onChange={e => { setToken(e.target.value); setRecord(null); }} /></label>
    <label className="block font-semibold">Certificate number<input className={input} value={number} onChange={e => { setNumber(e.target.value); setRecord(null); }} /></label>
    <button disabled={busy || !token || !number} onClick={() => act("lookup")} className={button}>Verify certificate</button>
    <p role="status">{message}</p>
    {record && <div className="space-y-5 rounded-2xl border border-line bg-cream p-5">
      <h2 className="text-xl font-bold">{record.quote.visitLabel}</h2>
      <p>{record.quote.region} · {record.quote.coverage} · ZIP {record.quote.zip}</p>
      <p>Recipient: {record.recipientName || "Not specified"}<br />Payment: {record.paymentStatus}{record.refundHold ? " — ON HOLD" : ""}<br />Delivery: {record.delivery}<br />Redemption: {record.redemptionStatus}<br />Remaining paid value: ${(record.remainingCents / 100).toFixed(2)}</p>
      {url && <a href={url} target="_blank" rel="noreferrer" className="font-bold underline">Open printable certificate</a>}
      <div className="border-t border-line pt-4"><h3 className="font-bold">Record service delivered</h3><p className="mt-2 text-sm">Verify weekday, region, recipient, and visit eligibility before providing care. Record redemption after service. For the complete purchased visit, apply the full remaining paid value. For a lower-priced visit, enter only the value applied.</p>
        <label className="mt-3 block">Value applied ($)<input type="number" min="0.01" step="0.01" className={input} value={amount} onChange={e => setAmount(e.target.value)} /></label>
        <label className="my-3 flex gap-3"><input type="checkbox" checked={delivered} onChange={e => setDelivered(e.target.checked)} />Service has been delivered and eligibility verified.</label>
        <button className={button} disabled={busy || !delivered || !amount || record.paymentStatus !== "COMPLETED" || record.refundHold || record.remainingCents === 0} onClick={() => act("redeem", { amountCents: Math.round(Number(amount) * 100), serviceDelivered: delivered, expectedVersion: record.version, operationId: crypto.randomUUID() })}>Record redemption</button>
      </div>
      <details><summary className="cursor-pointer font-bold">Transfer within this region</summary><input aria-label="New recipient name" placeholder="New recipient name" className={input} value={name} onChange={e => setName(e.target.value)} /><input aria-label="New recipient ZIP" placeholder="New recipient ZIP" className={input} value={zip} onChange={e => setZip(e.target.value)} /><label className="my-3 flex gap-3"><input type="checkbox" checked={eligible} onChange={e => setEligible(e.target.checked)} />I verified visit eligibility and service region.</label><button className={button} disabled={busy || !eligible} onClick={() => act("transfer", { recipientName: name, zip, eligibilityConfirmed: eligible })}>Save transfer</button></details>
      <details><summary className="cursor-pointer font-bold">Refund or delivery review</summary><p className="my-3 text-sm">Put a certificate on hold before issuing a refund through Square. Look it up afterward to reconcile the refund. Partial refunds and disputes remain on hold for review.</p><button className={button} disabled={busy} onClick={() => act("hold-refund")}>Hold for refund review</button><label className="my-3 flex gap-3"><input type="checkbox" checked={mailboxChecked} onChange={e => setMailboxChecked(e.target.checked)} />I checked the sending mailbox and confirmed the certificate email needs to be retried.</label><button className={button} disabled={busy || !mailboxChecked} onClick={() => act("retry-delivery", { mailboxChecked })}>Retry failed delivery</button></details>
    </div>}
  </div>;
}
