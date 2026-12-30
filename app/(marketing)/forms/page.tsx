import PageSearchSchema from "@/components/PageSearchSchema";
import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/ui";

export const metadata: Metadata = {
  alternates: { canonical: "/forms" },
  title: "Patient Forms — Go Chiro Mobile",
  description: "Access Go Chiro Mobile patient forms securely from your phone or computer.",
};

const FORMS = [
  {
    title: "New Patient Intake Form",
    description: "Health history, current concerns, consent and acknowledgments.",
    href: "/intake",
  },
  {
    title: "Group Visit New Patient Intake",
    description: "Read the guidance. Each new patient submits their own intake.",
    href: "/group-intake",
  },
  {
    title: "Tour & Event Patient Intake",
    description: "Short intake for tours, productions and sponsored events.",
    href: "/tour-intake",
  },
];

export default function FormsPage() {
  return (
    <>
      <PageSearchSchema
        path="/forms"
        name="Patient Forms — Go Chiro Mobile"
        description="Access Go Chiro Mobile patient forms securely from your phone or computer."
        type="CollectionPage"
      />
      <section className="bg-[#fffdf8] py-7 text-ink sm:py-10">
        <Container>
          <div className="max-w-3xl">
            <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Patient Forms
            </h1>
            <p className="mt-2 text-sm text-muted sm:text-base">
              Select the form for your visit.
            </p>
            <ul className="mt-5 space-y-2">
              {FORMS.map((form) => (
                <li key={form.href}>
                  <Link
                    href={form.href}
                    prefetch={false}
                    className="group flex items-center justify-between gap-3 rounded-lg border border-line bg-white px-4 py-3 transition-colors hover:border-navy hover:bg-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 sm:px-5"
                  >
                    <div className="min-w-0">
                      <h2 className="text-base font-bold leading-snug text-navy sm:text-lg">
                        {form.title}
                      </h2>
                      <p className="mt-1 text-sm leading-snug text-muted">
                        {form.description}
                      </p>
                    </div>
                    <span aria-hidden className="shrink-0 font-semibold text-navy">
                      Open →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {process.env.GOCHIRO_GROUP_CHECKIN_ENABLED === "true" &&
              /^[A-Za-z0-9_-]{20,}$/.test(process.env.GOCHIRO_GROUP_CHECKIN_SHEET_ID ?? "") && (
              <p className="mt-5 text-sm text-muted">
                Here for a group visit? Scan the check-in QR code provided at your visit.
              </p>
            )}
          </div>
        </Container>
      </section>
    </>
  );
}
