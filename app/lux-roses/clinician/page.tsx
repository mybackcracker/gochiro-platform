import type { Metadata } from "next";
import { ClinicianRoster } from "./roster";

export const metadata: Metadata = {
  title: "Lux and Roses clinician roster",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ClinicianPage() {
  return <ClinicianRoster />;
}
