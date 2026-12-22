import Image from "next/image";
import Link from "next/link";
import { giftPurchaseConfigured } from "@/lib/giftPurchase";
import type { Metadata } from "next";
import PageSearchSchema from "@/components/PageSearchSchema";
import ZipChecker from "@/components/ZipChecker";
import { SHOULDER_EXERCISE_IMAGE, DOCTOR_PORTRAIT_IMAGE } from "@/lib/images";
import JsonLd from "@/components/JsonLd";
import { localBusinessSchema } from "@/lib/businessSchema";
import { LOCAL_AREAS } from "@/lib/localAreas";
import { GOOGLE_BUSINESS_PROFILE_URL, TESTIMONIALS } from "@/lib/testimonials";
import styles from "./home.module.css";

const title = "Mobile Chiropractor in Delaware County, PA & Surrounding Areas";
const description =
  "Chiropractic care focused on less pain, better movement and greater strength. Home, workplace and event visits in Delaware County, Chester County and Philadelphia by arrangement.";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  title,
  description,
};

const concerns = [
  { name: "Back pain", href: "/conditions/low-back-pain" },
  { name: "Neck pain & stiffness", href: "/conditions/neck-pain" },
  { name: "Shoulder pain", href: "/conditions/shoulder-pain" },
  { name: "Hip pain", href: "/conditions/hip-pain" },
  { name: "Knee pain", href: "/conditions/knee-pain" },
  { name: "Arm, wrist & hand discomfort", href: "/conditions/wrist-hand-pain" },
];

export default function HomePage() {
  return (
    <>
      <PageSearchSchema path="/" name={title} description={description} />
      <JsonLd data={localBusinessSchema(Object.values(LOCAL_AREAS))} />
      <div className={styles.home}>
        {giftPurchaseConfigured() && Date.now() < Date.parse("2026-12-26T00:00:00-05:00") && (
          <aside aria-label="Christmas gift certificates" className="bg-navy px-4 py-4 text-white">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
              <div><p className="font-heading text-lg font-bold">Christmas Gift Certificates Now Available</p><p className="text-sm">Give a chiropractic home visit. Delivered electronically — no shipping or shopping required.</p></div>
              <Link href="/gift-certificates" className="rounded-lg bg-apricot px-4 py-3 font-bold text-navy">Purchase a Gift Certificate</Link>
            </div>
          </aside>
        )}
        <section className={styles.hero} aria-labelledby="home-heading">
          <div className={`${styles.wrap} ${styles.heroGrid}`}>
            <div className={styles.heroCopy}>
              <p className={styles.eyebrow}>Go Chiro Mobile · Dr. David DeFries</p>
              <h1 id="home-heading">Chiropractic care.<br /><span>Focused on results.</span></h1>
              <p className={styles.lead}>Less pain. Better movement. Greater strength.</p>
              <p className={styles.area}>
                We look at what may be causing your discomfort and where movement or strength
                is limited. Your care combines treatment with guidance to help you move better
                and build strength.
              </p>
              <p className={styles.contact}>
                Care at homes, workplaces, and events throughout Delaware County and surrounding
                areas, including Chester County. Philadelphia visits by arrangement.
              </p>
              <div className={styles.booking} id="service-area" role="region" aria-labelledby="booking-heading">
                <h2 id="booking-heading">Check availability &amp; fees</h2>
                <div className={styles.zip}><ZipChecker showGroupLinks={false} /></div>
              </div>
              {(giftPurchaseConfigured()) && <Link href="/gift-certificates" className={styles.textLink}>Purchase a gift certificate</Link>}
              <p className={styles.contact}>Questions? <a href="sms:+16104940412">Text</a> or <a href="tel:+16104940412">call 610-494-0412</a>.</p>
            </div>
            <figure className={styles.heroPhoto}>
              <Image
                src={SHOULDER_EXERCISE_IMAGE.src}
                alt={SHOULDER_EXERCISE_IMAGE.alt}
                fill
                preload
                sizes="(min-width: 1200px) 520px, (min-width: 900px) 44vw, calc(100vw - 40px)"
                className={styles.photo}
              />
              <figcaption className={styles.photoCaption}>Dr. David DeFries, DC <span>Chiropractic care brought to you</span></figcaption>
            </figure>
          </div>
        </section>

        <section className={styles.groupSection} aria-labelledby="group-heading">
          <div className={`${styles.wrap} ${styles.groupGrid}`}>
            <div>
              <p className={styles.eyebrow}>Family &amp; friends</p>
              <h2 id="group-heading">One location.<br />Your group.</h2>
            </div>
            <div className={styles.groupCopy}>
              <p>Get family or friends together for a Group Visit. Share the travel cost and arrange routine chiropractic care at one location.</p>
              <p className={styles.groupNote}>For wellness and routine care. New injuries or worsening symptoms need an individual visit.</p>
              <Link className={styles.primary} href="/group-visits">Explore Group Visits &amp; Pricing</Link>
            </div>
          </div>
        </section>

        <section className={`${styles.wrap} ${styles.details}`} aria-labelledby="concerns-heading">
          <div>
            <p className={styles.eyebrow}>Conditions &amp; care</p>
            <h2 id="concerns-heading">What’s getting<br />in your way?</h2>
            <nav aria-label="Common concerns" className={styles.concerns}>
              {concerns.map((concern) => <Link key={concern.href} href={concern.href}>{concern.name}</Link>)}
            </nav>
            <Link href="/conditions" className={styles.textLink}>All conditions &amp; concerns</Link>
          </div>
          <div className={styles.visit}>
            <p className={styles.eyebrow}>Your first visit</p>
            <h2>Know what to expect.</h2>
            <p>We discuss your concerns, assess your movement and strength, and explain what may be contributing to the problem. Together, we set goals for pain, mobility, and everyday function.</p>
            <p>I bring the chiropractic table and equipment.</p>
            <div className={styles.visitLinks}>
              <Link href="/what-to-expect" className={styles.textLink}>About your first visit</Link>
              <Link href="/pricing" className={styles.textLink}>Visit pricing &amp; payment</Link>
            </div>
          </div>
        </section>

        <section className={styles.trustSection} aria-labelledby="doctor-heading">
          <div className={`${styles.wrap} ${styles.doctor}`}>
            <div className={styles.doctorPhoto}>
              <Image src={DOCTOR_PORTRAIT_IMAGE.src} alt={DOCTOR_PORTRAIT_IMAGE.alt} fill sizes="(min-width: 900px) 300px, calc(100vw - 40px)" className={styles.photo} />
            </div>
            <div className={styles.doctorCopy}>
              <p className={styles.eyebrow}>Meet your chiropractor</p>
              <h2 id="doctor-heading">Dr. David DeFries</h2>
              <p>A third-generation chiropractor practicing since 2003. Your care starts with listening, examining the problem, and explaining your options.</p>
              <Link href="/about" className={styles.textLink}>Meet Dr. DeFries</Link>
            </div>
          </div>
          <div className={`${styles.wrap} ${styles.reviews}`}>
            <div className={styles.reviewHeading}>
              <h3>From our patients</h3>
              <a href={GOOGLE_BUSINESS_PROFILE_URL} className={styles.textLink}>Read Google reviews</a>
            </div>
            <div className={styles.reviewGrid}>
              {TESTIMONIALS.map((review) => (
                <figure key={review.id} className={styles.review}>
                  <blockquote>“{review.quote}”</blockquote>
                  <figcaption>{review.name}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        <section className={`${styles.wrap} ${styles.closing}`} aria-labelledby="closing-heading">
          <div>
            <h2 id="closing-heading">Let’s arrange your visit.</h2>
            <p>Check your location, availability, and fees.</p>
          </div>
          <a className={styles.primary} href="#service-area">Check Availability &amp; Fees</a>
        </section>
      </div>
    </>
  );
}
