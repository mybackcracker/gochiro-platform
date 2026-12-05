import type { Metadata } from "next";
import { connection } from "next/server";
import { giftSquareEnabled } from "@/lib/squareCheckout";
import { Container, H1, Lede, Section } from "@/components/ui";
import GiftForm from "./GiftForm";

export const metadata: Metadata = {
  title: "Christmas Gift Certificates | Go Chiro Mobile",
  description: "Give a prepaid chiropractic house call for one, two, or a small group in Delaware County and surrounding communities.",
  alternates: { canonical: "/gift" },
};

export default async function GiftPage() {
  await connection();
  return (
    <>
      <Section tone="navy" className="!py-12 sm:!py-16">
        <Container narrow>
          <p className="mb-3 text-sm font-bold uppercase tracking-wider text-white/85">Christmas gift certificates</p>
          <H1 onDark>Give a house call.</H1>
          <Lede onDark className="mt-5 max-w-xl">
            Dr. David DeFries brings the chiropractic table to them. You cover the visit now, and they can schedule a weekday appointment.
          </Lede>
        </Container>
      </Section>
      <Section tone="cream" className="!py-10 sm:!py-14">
        <Container narrow><GiftForm squareEnabled={giftSquareEnabled()} /></Container>
      </Section>
    </>
  );
}
