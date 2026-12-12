"use client";

import { useState, type FormEvent } from "react";
import type { SalonRegistration } from "@/lib/salonRules.mjs";
import styles from "../registration.module.css";

const apiPath = "/api/lux-roses/admin";

export function ClinicianRoster() {
  const [token, setToken] = useState("");
  const [rows, setRows] = useState<SalonRegistration[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const response = await fetch(apiPath, { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
    if (!response.ok) {
      setRows(null);
      throw new Error("The clinician roster could not be opened.");
    }
    setRows((await response.json()).rows);
  }

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function decide(payload: Record<string, unknown>) {
    void run(async () => {
      const response = await fetch(apiPath, {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error((await response.json()).error || "The request could not be updated.");
      await refresh();
    });
  }

  return (
    <main className={styles.page}>
      <div className={styles.frame}>
        <article className={styles.card}>
          <h1>Lux and Roses clinician roster</h1>
          {rows === null ? (
            <form className={styles.form} onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              void run(refresh);
            }}>
              <label>Clinician access code <input type="password" value={token} onChange={event => setToken(event.target.value)} required autoComplete="off" /></label>
              <button className={styles.primary} disabled={busy}>Open roster</button>
            </form>
          ) : (
            <>
              <button className={styles.secondary} type="button" disabled={busy} onClick={() => void run(refresh)}>Refresh roster</button>
              <button className={styles.back} type="button" disabled={busy} onClick={() => {
                setToken("");
                setRows(null);
                setError("");
              }}>Close roster</button>
              {rows.length === 0 && <p>No registrations yet.</p>}
              {rows.map(row => (
                <section key={row.requestId} className={styles.guidance}>
                  <h2>{row.name}</h2>
                  <p>{row.kind === "first" ? "First-time visit" : "Returning patient"} · {row.status} · ${row.fee}{row.minutes ? " · " + row.minutes + " minutes" : ""}</p>
                  <p>{row.email}<br />{row.phone}</p>
                  {row.status === "pending" && (
                    <form className={styles.form} onSubmit={event => {
                      event.preventDefault();
                      const form = new FormData(event.currentTarget);
                      decide({ requestId: row.requestId, action: "approve", minutes: Number(form.get("minutes")) });
                    }}>
                      <label>Planned minutes <input type="number" name="minutes" min="1" max="60" step="1" required /></label>
                      <button className={styles.primary} disabled={busy}>Approve request</button>
                      <button className={styles.secondary} type="button" disabled={busy} onClick={() => decide({ requestId: row.requestId, action: "decline" })}>Decline request</button>
                    </form>
                  )}
                  {row.status === "confirmed" && (
                    <button className={styles.secondary} type="button" disabled={busy} onClick={() => {
                      if (window.confirm("Cancel this registration?")) decide({ requestId: row.requestId, action: "cancel" });
                    }}>Cancel registration</button>
                  )}
                  {row.mail?.some(job => job.status === "queued") && (
                    <button className={styles.secondary} type="button" disabled={busy} onClick={() => decide({ requestId: row.requestId, action: "deliver-queued" })}>Send queued emails</button>
                  )}
                  {row.mail?.filter(job => job.status !== "superseded").map(job => (
                    <div key={job.id}>
                      <p>{job.recipient === "patient" ? "Patient email" : "Practice email"} · {job.stage} · {job.status}</p>
                      {(job.status === "review" || job.status === "sending") && (
                        <>
                          <p>Search Sent mail for <code>rfc822msgid:lux-roses.{job.id}@gochiromobile.com</code> before reconciling.</p>
                          <button className={styles.secondary} type="button" disabled={busy} onClick={() => decide({ requestId: row.requestId, jobId: job.id, action: "mark-sent" })}>Mark as sent</button>
                          <button className={styles.secondary} type="button" disabled={busy} onClick={() => {
                            if (window.confirm("Confirm that this message was never sent before retrying.")) {
                              decide({ requestId: row.requestId, jobId: job.id, action: "retry-unsent" });
                            }
                          }}>Retry after checking Sent mail</button>
                        </>
                      )}
                    </div>
                  ))}
                </section>
              ))}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </article>
      </div>
    </main>
  );
}
