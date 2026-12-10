import type { Metadata } from "next";

const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL
  ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000");

export const siteOrigin = new URL(configuredSiteUrl).origin;

export function pageMetadata(path: string, title: string, description: string): Metadata {
  const canonical = new URL(path, siteOrigin).toString();
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { type: "website", siteName: "Querio", title, description, url: canonical },
    twitter: { card: "summary_large_image", title, description },
  };
}

export const privatePageMetadata: Metadata = {
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};
