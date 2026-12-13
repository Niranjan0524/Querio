import type { Metadata } from "next";

export const productionSiteOrigin = "https://practice-sql-dbms.vercel.app";
const configuredSiteUrl = process.env.NODE_ENV === "production"
  ? productionSiteOrigin
  : process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000");

export const siteOrigin = new URL(configuredSiteUrl).origin;

export function canonicalUrl(path: string): string {
  const canonical = new URL(path, siteOrigin);
  canonical.search = "";
  canonical.hash = "";
  if (canonical.pathname.length > 1) canonical.pathname = canonical.pathname.replace(/\/+$/, "");
  return canonical.toString();
}

export function pageMetadata(path: string, title: string, description: string, index = true): Metadata {
  const canonical = canonicalUrl(path);
  return {
    title,
    description,
    alternates: { canonical },
    robots: { index, follow: true, googleBot: { index, follow: true } },
    openGraph: {
      type: "website",
      siteName: "Querio",
      title,
      description,
      url: canonical,
      images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Querio SQL practice and lessons" }],
    },
    twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
  };
}

export const privatePageMetadata: Metadata = {
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};
