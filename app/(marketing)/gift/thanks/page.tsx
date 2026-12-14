import type { Metadata } from "next";
export const metadata: Metadata = { title: "Gift purchase | Go Chiro Mobile", robots: { index: false, follow: false } };
export default function GiftThanks() {
  return <section className="mx-auto max-w-2xl px-5 py-16"><h1 className="text-3xl font-extrabold">Thank you for choosing a house call.</h1>
    <p className="mt-5 leading-relaxed">After Square confirms completed payment, we’ll email your printable gift certificate to the email entered on the gift page. A Square receipt is separate from the certificate.</p>
    <p className="mt-4 leading-relaxed">Check your inbox and spam folder. If the certificate hasn’t arrived within 15 minutes, call or text <a href="sms:+16104940412" className="font-bold underline">610-494-0412</a>. Please don’t make another purchase.</p>
    <p className="mt-4">The recipient calls or texts to arrange a weekday visit using the certificate number.</p></section>;
}
