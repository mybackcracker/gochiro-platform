import type { Metadata } from "next";
import { Registration } from "./registration";
import { readSalonPricing } from "@/lib/salonRegistration";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lux and Roses Group Visit | Go Chiro Mobile",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function LuxAndRosesPage() {
  return <Registration pricing={await readSalonPricing()} />;
}
