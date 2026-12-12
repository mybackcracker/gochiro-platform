"use client";

import { useRef, useState, type FormEvent } from "react";
import styles from "./registration.module.css";

type Visit = "first" | "returning";
type Pricing = { first: number; returning: number | null; late: boolean; closed: boolean; firstAvailable: boolean };

type Receipt = {
  status: "confirmed" | "pending" | "cancelled" | "declined";
  fee: number;
  late: boolean;
};

export function Registration({ pricing }: { pricing: Pricing }) {
  const [visit, setVisit] = useState<Visit | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const attempt = useRef<{ details: string; id: string } | null>(null);
  const sendingRef = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!visit || sendingRef.current) return;
    const fields = new FormData(event.currentTarget);
    const details = {
      kind: visit,
      name: String(fields.get("name") ?? "").trim(),
      email: String(fields.get("email") ?? "").trim(),
      phone: String(fields.get("phone") ?? "").trim(),
    };
    const serialized = JSON.stringify(details);
    if (attempt.current?.details !== serialized) {
      attempt.current = { details: serialized, id: crypto.randomUUID() };
    }
    sendingRef.current = true;
    setSending(true);
    setError("");
    try {
      const res = await fetch("/api/lux-roses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...details, requestId: attempt.current.id, quotedFee: pricing[visit] }),
      });
      const result = await res.json();
      if (!res.ok) {
        setError(result.error || "We couldn't submit your request. Please try again.");
        return;
      }
      setReceipt(result);
    } catch {
      setError("We couldn't check your submission. Try again with the same details, or contact us.");
    } finally {
      setSending(false);
      sendingRef.current = false;
    }
  }

  const price = visit ? pricing[visit] : null;
  const closed = pricing.closed || (visit === "first" && !pricing.firstAvailable);

  return (
    <main className={styles.page}>
      <div className={styles.frame}>
        <header className={styles.brand}>GO CHIRO <span>MOBILE</span></header>
        <article className={styles.card}>
          <h1>Lux and Roses Group Visit</h1>
          <p className={styles.date}>
            Wednesday, December 23, 2026<br />
            <strong>Starting at 6:30 p.m. Eastern</strong>
          </p>
          {receipt ? (
            <div className={styles.notice} role="status">
              <h2>{receipt.status === "confirmed" ? "Your place is confirmed" :
                receipt.status === "pending" ? "Request received" :
                receipt.status === "cancelled" ? "Registration cancelled" : "Request declined"}</h2>
              {receipt.status === "pending" && <p>Your place is pending clinician approval.</p>}
              {(receipt.status === "confirmed" || receipt.status === "pending") && (
                <p>{receipt.status === "pending" ? "Fee if approved" : "Fee"} ${receipt.fee}. Pay at the visit by cash or Venmo.</p>
              )}
              {!receipt.late && visit === "returning" && receipt.fee === 50 &&
                (receipt.status === "confirmed" || receipt.status === "pending") && <p>The fee drops to $40 if five or more participants register by the deadline.</p>}
              <p><a href="/contact">Contact Go Chiro Mobile</a> for changes or help.</p>
            </div>
          ) : !visit ? (
            <>
              <button className={styles.primary} type="button" onClick={() => setVisit("first")}>First time visit</button>
              <button className={styles.secondary} type="button" onClick={() => setVisit("returning")}>I’m a returning patient</button>
            </>
          ) : (
            <>
              <button className={styles.back} type="button" disabled={sending} onClick={() => {
                if (formOpen) setFormOpen(false);
                else setVisit(null);
                setError("");
              }}>← Back</button>
              <h2>{visit === "first" ? "First time visit" : "Returning patient"}</h2>
              {price !== null && <p className={styles.price}>${price}</p>}
              {visit === "returning" && !pricing.late && (
                <p className={styles.notice}>The fee drops to $40 if five or more participants register by December 21 at 6:30 p.m. Eastern. First-time participants count.</p>
              )}
              {(pricing.late || visit === "first") && <p>Your place requires clinician approval and available time.</p>}
              {price !== null && <p>Pay at the visit by cash or Venmo.</p>}
              {!formOpen ? (
                <>
                  <section className={styles.guidance}>
                    <h3>Is a group visit right for you?</h3>
                    <p>For moderate to severe pain, an ongoing condition needing evaluation, multiple concerns, a new injury, or worsening symptoms, <a href="/contact">contact us</a> before booking. An individual visit may be more appropriate.</p>
                  </section>
                  <button className={styles.primary} type="button" disabled={closed} onClick={() => setFormOpen(true)}>Continue with group visit</button>
                  <a className={styles.secondary} href={visit === "first" ? "/book?start=new" : "/book?start=returning"}>Schedule an individual visit</a>
                  {closed && <p role="status">Online registration is unavailable. <a href="/contact">Contact us</a> for help.</p>}
                </>
              ) : (
                <form className={styles.form} onSubmit={submit}>
                  <label>Full name <input name="name" autoComplete="name" required maxLength={100} disabled={sending} /></label>
                  <label>Email <input name="email" type="email" autoComplete="email" required maxLength={254} disabled={sending} /></label>
                  <label>Phone <input name="phone" type="tel" autoComplete="tel" required maxLength={30} disabled={sending} /></label>
                  <button className={styles.primary} type="submit" disabled={sending}>{sending ? "Submitting…" : "Submit registration"}</button>
                  {error && <p role="alert">{error}</p>}
                </form>
              )}
            </>
          )}
        </article>
      </div>
    </main>
  );
}
