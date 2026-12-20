import { SERVICE_AREA_STATEMENT } from "@/lib/serviceArea";
import Link from "next/link";
import { giftLedgerConfigured } from "@/lib/giftLedger";
import { giftProgramReady } from "@/lib/giftCertificates";
import { PUBLIC_CONTACT_EMAIL, BUSINESS_NAME, BUSINESS_PHONE, DOCTOR_NAME } from "@/lib/gochiro";

const FOOTER_LINKS = [
  { href: "/about", label: "About" },
  { href: "/conditions", label: "Conditions" },
  { href: "/treatments", label: "Treatments" },
  { href: "/articles", label: "Articles" },
  { href: "/philosophy", label: "Our Philosophy" },
  { href: "/what-to-expect", label: "What to Expect" },
  { href: "/pricing", label: "Pricing" },
  ...((giftLedgerConfigured() && giftProgramReady()) ? [{ href: "/gift-certificates", label: "Gift Certificates" }] : []),
  { href: "/group-visits", label: "Group Visits" },
  { href: "/workplace-care", label: "Workplace Care" },
  { href: "/service-areas", label: "Service Areas" },
  { href: "/philadelphia", label: "Philadelphia Care" },
  { href: "/philadelphia/hotel-visits", label: "Hotel & Traveler Care" },
  { href: "/touring-production-care", label: "Touring Production Care" },
  { href: "/book-online", label: "Book Online" },
  { href: "/contact", label: "Contact" },
];

export default function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="bg-navy-dark text-white/80">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-10 px-4 py-14 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div>
          <p className="font-heading text-2xl font-extrabold text-white">{BUSINESS_NAME}</p>
          <p className="mt-3 text-sm">
            <a href={`tel:${BUSINESS_PHONE}`} className="transition-colors hover:text-white">
              {BUSINESS_PHONE}
            </a>
            {" · "}
            <a href={`mailto:${PUBLIC_CONTACT_EMAIL}`} className="transition-colors hover:text-white">
              {PUBLIC_CONTACT_EMAIL}
            </a>
          </p>
          <p className="mt-3 max-w-sm text-sm">{SERVICE_AREA_STATEMENT}</p>
        </div>
        <nav className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          {FOOTER_LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="transition-colors hover:text-white">
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="border-t border-white/10 px-4 py-4 text-center text-xs text-white/60 sm:px-6">
        {DOCTOR_NAME} — Pennsylvania license DC008983. © {year} {BUSINESS_NAME}.
      </div>
    </footer>
  );
}
