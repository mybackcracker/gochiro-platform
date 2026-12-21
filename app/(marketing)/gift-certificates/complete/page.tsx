import type { Metadata } from "next";
import GiftDeliveryForm from "./GiftDeliveryForm";

export const metadata: Metadata = { title: "Personalize your gift certificate — Go Chiro Mobile", robots: {index: false, follow: false} };
export const dynamic = "force-dynamic";
export default async function GiftCompletePage({searchParams}: {searchParams: Promise<{order_id?: string; orderId?: string}>}) {
  const params = await searchParams;
  const orderId = typeof params.order_id === "string" ? params.order_id : typeof params.orderId === "string" ? params.orderId : "";
  return <section className="bg-cream px-4 py-12 sm:py-20">
    <div className="mx-auto max-w-xl">
      <p className="font-heading text-sm font-bold uppercase tracking-widest text-accent">Go Chiro Mobile</p>
      <h1 className="mt-3 font-heading text-3xl font-extrabold text-navy sm:text-4xl">Personalize your gift certificate</h1>
      <GiftDeliveryForm orderId={orderId} />
    </div>
  </section>;
}
