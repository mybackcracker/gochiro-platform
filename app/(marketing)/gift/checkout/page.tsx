import type { Metadata } from "next";
import { Container, PageHeader, P, Section } from "@/components/ui";
import { BUSINESS_PHONE } from "@/lib/gochiro";

export const metadata: Metadata = {
  title: "Get Your Gift Certificate | Go Chiro Mobile",
  robots: { index: false, follow: false },
};

export default function GiftCheckoutPage() {
  return (
    <Section>
      <Container narrow>
        <PageHeader title="Get your gift certificate" />
        <P>Check your email for your Square receipt. Text us with the gift reference from the receipt and the name you’d like on the certificate. We’ll verify the payment and send you a certificate you can print or forward.</P>
        <P>
          <a className="font-bold text-navy underline" href="sms:+16104940412">Text {BUSINESS_PHONE}</a>
        </P>
      </Container>
    </Section>
  );
}
