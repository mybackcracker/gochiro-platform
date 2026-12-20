import { giftLedgerConfigured } from "@/lib/giftLedger";
import { giftProgramReady } from "@/lib/giftCertificates";
import { ARTICLES } from "@/lib/articles";
import { CONDITIONS } from "@/lib/conditions";
import { EXERCISES } from "@/lib/exercises";
import type { MetadataRoute } from "next";
import { getLocalAreaSlugs } from "@/lib/localAreas";

import { SCHEMA_SITE_URL as BASE_URL } from "@/lib/businessSchema";

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes = [
    "",
    "/about",
    "/articles",
    "/book-online",
    "/contact",
    "/conditions",
    "/treatments",
    "/whole-person-approach",
    "/philadelphia",
    "/philadelphia/workplace",
    "/philadelphia/hotel-visits",
    "/check-your-location",
    "/forms",
    "/group-intake",
    "/exercises",
    "/high-intensity-laser-therapy",
    "/group-visits",
    "/workplace-care",
    "/group-visits/standard",
    "/group-visits/premium",
    "/philosophy",
    "/pricing",
    ...((giftLedgerConfigured() && giftProgramReady()) ? ["/gift-certificates"] : []),
    "/service-areas",
    "/touring-production-care",
    "/film-tv-production-care",
    "/touring-production-care/care-approach",
    "/touring-production-care/how-it-works",
    "/touring-production-care/request",
    "/what-to-expect",
  ];

  const staticPages: MetadataRoute.Sitemap = staticRoutes.map((route) => ({
    url: `${BASE_URL}${route}`,
    changeFrequency: "monthly",
    priority:
      route === "" ? 1 : route === "/service-areas" || route === "/touring-production-care" ? 0.9 : 0.8,
  }));

  const localAreaPages: MetadataRoute.Sitemap = getLocalAreaSlugs().map((slug) => ({
    url: `${BASE_URL}/service-areas/${slug}`,
    changeFrequency: "monthly",
    priority: 0.8,
  }));

  const exercisePages: MetadataRoute.Sitemap = Object.keys(EXERCISES).map(slug => ({
    url: `${BASE_URL}/exercises/${slug}`,
    changeFrequency: "monthly",
    priority: 0.5,
  }));

  const conditionPages: MetadataRoute.Sitemap = CONDITIONS.map(({ slug }) => ({
    url: `${BASE_URL}/conditions/${slug}`, changeFrequency: "monthly", priority: 0.8,
  }));
  return [...staticPages, ...localAreaPages, ...exercisePages, ...conditionPages, ...ARTICLES.map(article => ({ url: `${BASE_URL}/articles/${article.slug}`, lastModified: article.published, changeFrequency: "monthly" as const, priority: 0.8 }))];
}
