import type { Metadata } from "next";
import Link from "next/link";
import GiftPurchase from "./GiftPurchase";
import { giftLedgerConfigured } from "@/lib/giftLedger";
import { giftPurchaseConfigured } from "@/lib/giftPurchase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Chiropractic Home Visit Gift Certificates — Go Chiro Mobile",
  description: "Give someone a first chiropractic home visit. Check their service ZIP code for pricing and eligibility.",
  alternates: { canonical: "/gift-certificates" },
  robots: { index: giftPurchaseConfigured(), follow: giftPurchaseConfigured() },
};

export default function GiftCertificatesPage() {
  return (
    <>
      <section className="bg-cream px-4 py-12 sm:px-6 sm:py-20">
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1fr_0.95fr] lg:items-center">
          <div>
            <p className="font-heading text-sm font-bold uppercase tracking-widest text-accent">Go Chiro Mobile · Gift certificates</p>
            <h1 className="mt-4 max-w-xl text-4xl font-extrabold leading-tight text-navy sm:text-5xl">Give the gift of better movement.</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">A comprehensive first chiropractic visit for someone you care about, in the comfort of their own home.</p>
            <ul className="mt-6 space-y-3 text-base text-ink">
              {[
                "Initial evaluation of their concerns, movement and function",
                "Chiropractic treatment when clinically appropriate",
                "Personalized recommendations for continued improvement",
                "One weekday home visit (pricing varies by service area)",
              ].map(item => <li key={item} className="flex items-start gap-3"><span aria-hidden className="font-bold text-accent">✓</span><span>{item}</span></li>)}
            </ul>
            <p className="mt-6 text-sm text-muted">Dr. David DeFries, DC · Third-generation chiropractor · Practicing since 2003</p>
          </div>
          <GiftPurchase purchaseReady={giftPurchaseConfigured()} />
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-2">
        <div>
          <h2 className="text-2xl font-bold text-navy">Already have a certificate?</h2>
          <p className="mt-3 max-w-xl leading-relaxed text-muted">Enter your certificate number and service ZIP code, then choose an available weekday appointment. Your prepaid certificate covers the visit, so there is no need to pay again.</p>
          {giftLedgerConfigured() ? <Link href="/book?start=gift" className="mt-5 inline-block rounded-lg bg-accent px-5 py-3 font-bold text-white hover:bg-navy">Redeem gift certificate</Link> : <p className="mt-5 text-sm text-muted">Online redemption is not available yet.</p>}
        </div>
        <div>
          <h2 className="text-2xl font-bold text-navy">Good to know</h2>
          <ul className="mt-3 space-y-3 leading-relaxed text-muted">
            <li>For a new patient, at the service ZIP code selected when purchasing.</li>
            <li>The certificate covers the purchased weekday visit without extra payment, even if regular prices increase. Weekend visits or changes of location are subject to availability and any agreed price difference.</li>
            <li>The recipient chooses their appointment with us; no obligation to continue care.</li>
            <li>For questions about eligibility or certificate changes, please <Link href="/contact" className="font-semibold text-accent underline">contact the practice</Link> before purchase.</li>
          </ul>
        </div>
      </section>
    </>
  );
}
