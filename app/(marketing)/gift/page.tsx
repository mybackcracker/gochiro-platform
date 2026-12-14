import type { Metadata } from "next";
import GiftForm from "./GiftForm";
import { checkoutReady } from "@/lib/gifts/security";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Give a Chiropractic House Call | Go Chiro Mobile", robots: { index: false, follow: false } };
export default function GiftPage() {
  return <section className="bg-cream px-5 py-12 sm:py-20"><div className="mx-auto grid max-w-5xl gap-9 lg:grid-cols-[.85fr_1.15fr]">
    <div><p className="text-sm font-bold uppercase tracking-[.2em] text-accent">Go Chiro Mobile · Holiday gifts</p>
      <h1 className="mt-5 text-4xl font-extrabold leading-tight text-navy sm:text-5xl">A house call.<br />A thoughtful gift.</h1>
      <p className="mt-5 text-lg leading-relaxed text-muted">Give someone the convenience of a chiropractic visit at home.</p>
      <div className="mt-7 rounded-2xl border border-line bg-white/70 p-5 text-sm leading-7 text-ink">Choose the visit. Receive a printable certificate by email after payment is verified. Your recipient calls or texts to schedule.</div>
      <p className="mt-5 text-sm text-muted">Weekday visits only. No expiration or certificate fees.</p>
    </div><GiftForm enabled={checkoutReady()} policyApproved={process.env.GIFTS_POLICY_APPROVED === "true"} />
  </div></section>;
}
