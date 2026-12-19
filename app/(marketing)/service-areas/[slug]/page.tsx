import PageSearchSchema from "@/components/PageSearchSchema";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocalArea, getLocalAreaSlugs } from "@/lib/localAreas";
import LocalAreaPage from "@/components/LocalAreaPage";
import JsonLd from "@/components/JsonLd";
import { townServiceSchema } from "@/lib/businessSchema";

export function generateStaticParams() {
  return getLocalAreaSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const content = getLocalArea(slug);
  if (!content) return {};
  return {
    // Test broader local search wording in Boothwyn only; preserve the established
    // location-first title format for all other service-area pages.
    title: content.slug === "boothwyn" ? content.metaTitle : `${content.town}, PA Mobile Chiropractor | Go Chiro Mobile`,
    description: content.metaDescription,
    alternates: { canonical: `/service-areas/${content.slug}` },
  };
}

export default async function LocalAreaRoute({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const content = getLocalArea(slug);
  if (!content) notFound();
  return (
    <>
      <PageSearchSchema path={`/service-areas/${content.slug}`} name={`Mobile chiropractic care in ${content.town}, PA`} description={content.metaDescription} />
      <JsonLd data={townServiceSchema(content)} />
      <LocalAreaPage content={content} />
    </>
  );
}
