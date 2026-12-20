import type { Metadata } from "next";
import GiftManager from "./GiftManager";
export const metadata: Metadata = { title: "Gift certificate administration", robots: { index: false, follow: false } };
export default function GiftManagePage() { return <section className="mx-auto max-w-3xl px-5 py-12"><h1 className="text-3xl font-extrabold">Gift certificate administration</h1><GiftManager /></section>; }
