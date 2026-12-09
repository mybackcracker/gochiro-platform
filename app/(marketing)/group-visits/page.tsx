import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import PageSearchSchema from "@/components/PageSearchSchema";
import { HOME_VISIT_IMAGE } from "@/lib/images";
import { GROUP_VISIT_MIN_PARTICIPANTS, GROUP_VISIT_MAX_PARTICIPANTS } from "@/lib/gochiro";

const title = "Group Chiropractic Visits for Family & Friends | Go Chiro Mobile";
const description = "Arrange routine chiropractic care for family and friends at one location. Share travel costs, explore group pricing, and check availability with Go Chiro Mobile.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/group-visits" },
};

const primary = "inline-flex min-h-12 items-center justify-center rounded-lg bg-apricot px-6 py-3.5 text-base font-bold text-navy transition-colors hover:bg-apricot-light";
const textLink = "inline-flex min-h-11 items-center text-base font-semibold underline decoration-accent underline-offset-4 hover:text-accent";

export default function GroupVisitsPage() {
  return (
    <>
      <PageSearchSchema path="/group-visits" name={title} description={description} type="CollectionPage" />
      <div className="bg-white text-ink">
        <section aria-labelledby="group-heading" className="mx-auto grid max-w-[1200px] items-center gap-8 px-5 py-10 sm:px-6 sm:py-14 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
          <div>
            <p className="mb-5 text-sm font-bold uppercase tracking-wider text-accent">Group Visits · Dr. David DeFries</p>
            <h1 id="group-heading" className="font-heading text-[clamp(2.25rem,4.4vw,3.75rem)] font-bold leading-[1.08] tracking-[-.045em]">
              Chiropractic care.<br /><span className="text-accent">For family &amp; friends.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
              Bring {GROUP_VISIT_MIN_PARTICIPANTS}–{GROUP_VISIT_MAX_PARTICIPANTS} people together at one location for routine chiropractic care. Share the travel cost, with time set aside for each person.
            </p>
            <div className="mt-7 flex flex-col items-stretch gap-3 sm:items-start">
              <Link href="/book?start=group" className={primary}>Check Group Availability &amp; Fees</Link>
              <a href="#group-pricing" className={textLink}>Explore group pricing</a>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-muted">For wellness and routine care. New injuries, new complaints, or worsening symptoms need an individual visit.</p>
          </div>
          <figure className="relative m-0 aspect-[4/3] overflow-hidden rounded-[4px_4px_40px_4px] bg-slate-100 lg:aspect-[4/4.3]">
            <Image src={HOME_VISIT_IMAGE.src} alt={HOME_VISIT_IMAGE.alt} fill preload sizes="(min-width: 1200px) 480px, (min-width: 1024px) 42vw, calc(100vw - 40px)" className="object-cover" />
            <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy-dark/95 to-transparent px-6 pb-6 pt-12 text-base font-semibold text-white">I bring the table and equipment.</figcaption>
          </figure>
        </section>

        <section aria-labelledby="how-heading" className="bg-[#fcebe1] py-10 sm:py-12">
          <div className="mx-auto grid max-w-[1200px] gap-7 px-5 sm:px-6 lg:grid-cols-[.85fr_1.15fr] lg:gap-16">
            <h2 id="how-heading" className="font-heading text-3xl font-bold leading-tight sm:text-4xl">One location.<br />One group booking.</h2>
            <ul className="space-y-4 text-base leading-relaxed">
              <li><strong>Get your group together.</strong> Family or friends can meet at a home or another suitable location.</li>
              <li><strong>Choose your visit.</strong> Enter the numbers of new and existing patients. The scheduler shows the group total before you confirm.</li>
              <li><strong>Prepare for care.</strong> Each new patient completes their own intake. The person booking coordinates the group and is responsible for the total.</li>
            </ul>
          </div>
        </section>

        <section id="group-pricing" aria-labelledby="pricing-heading" className="mx-auto grid max-w-[1200px] scroll-mt-28 gap-8 px-5 py-12 sm:px-6 sm:py-16 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 id="pricing-heading" className="font-heading text-3xl font-bold leading-tight sm:text-4xl">Pricing for your location</h2>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-muted">Your total depends on the location, group size, number of new patients, and selected day. Check the pricing pages below or go straight to scheduling.</p>
            <nav aria-label="Group pricing by location" className="mt-6 flex flex-col divide-y divide-line border-y border-line">
              <Link className={`${textLink} py-3`} href="/group-visits/standard">Delaware County group pricing</Link>
              <Link className={`${textLink} py-3`} href="/group-visits/premium">Main Line &amp; West Chester group pricing</Link>
            </nav>
          </div>
          <div className="border-t border-line pt-8 lg:border-l lg:border-t-0 lg:pl-12 lg:pt-0">
            <h2 className="font-heading text-2xl font-bold leading-tight sm:text-3xl">Ready to arrange your group?</h2>
            <div className="mt-6"><Link className={`${primary} w-full sm:w-auto`} href="/book?start=group">Check Group Availability &amp; Fees</Link></div>
            <p className="mt-5 text-base leading-relaxed text-muted">More than {GROUP_VISIT_MAX_PARTICIPANTS} people or a question before booking? <a href="sms:+16104940412" className="font-semibold text-ink underline underline-offset-4">Text</a> or <a href="tel:+16104940412" className="font-semibold text-ink underline underline-offset-4">call 610-494-0412</a>.</p>
            <p className="mt-5 text-base leading-relaxed text-muted">Organizing care for employees or a crew? <Link href="/workplace-care" className="font-semibold text-ink underline underline-offset-4">Explore workplace care.</Link></p>
          </div>
        </section>
      </div>
    </>
  );
}
