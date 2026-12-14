import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import { AuthProvider } from "@/features/account/auth-context";
import { AnalyticsProvider } from "@/features/analytics/analytics-provider";
import { NavigationLoadingIndicator } from "@/components/navigation-loading-indicator";
import { FeedbackLauncher } from "@/components/feedback-launcher";
import { ProgressImportPrompt } from "@/features/progress/progress-import-prompt";
import "./globals.css";
import "@/features/analytics/analytics.css";
import "@/features/progress/progress-import-prompt.css";
import { Analytics } from "@vercel/analytics/next"
import { siteOrigin } from "@/lib/site-metadata";
import { JsonLd } from "@/components/json-ld";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const initializeTheme = `try {
  const savedTheme = localStorage.getItem("querio-theme");
  const theme = savedTheme === "light" || savedTheme === "dark"
    ? savedTheme
    : location.pathname.startsWith("/learn")
      ? "light"
      : matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
} catch {
  document.documentElement.dataset.theme = location.pathname.startsWith("/learn") ? "light" : "dark";
}`;
const syncThemeIcon = `const syncThemeIcon = () => {
  const theme = document.documentElement.dataset.theme === "light" ? "light" : "dark";
  document.querySelectorAll('link[rel~="icon"]').forEach((icon) => {
    icon.href = '/querio-icon-' + theme + '.svg';
  });
};
syncThemeIcon();
new MutationObserver(syncThemeIcon).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
new MutationObserver(syncThemeIcon).observe(document.head, { childList: true, subtree: true });`;

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: { default: "Querio — Free SQL Practice and Lessons", template: "%s | Querio" },
  description: "Learn SQL step by step and practice interview questions with a free, browser-based SQLite workspace.",
  applicationName: "Querio",
  openGraph: {
    type: "website",
    siteName: "Querio",
    title: "Querio — Free SQL Practice and Lessons",
    description: "Learn SQL step by step and practice interview questions with a free, browser-based SQLite workspace.",
    url: siteOrigin,
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Querio SQL practice and lessons" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Querio — Free SQL Practice and Lessons",
    description: "Learn SQL step by step and practice interview questions with a free, browser-based SQLite workspace.",
    images: ["/opengraph-image"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <Script
          dangerouslySetInnerHTML={{ __html: initializeTheme }}
          id="querio-theme-initializer"
          strategy="beforeInteractive"
        />
        <Script
          dangerouslySetInnerHTML={{ __html: syncThemeIcon }}
          id="querio-theme-icon-sync"
          strategy="beforeInteractive"
        />
      </head>
      <body className={`${geist.variable} ${geistMono.variable}`}>
       <JsonLd data={{
         "@context": "https://schema.org",
         "@type": "WebSite",
         name: "Querio",
         url: siteOrigin,
         description: "Learn SQL step by step and practice interview questions with a free, browser-based SQLite workspace.",
         inLanguage: "en",
       }} />
       <Analytics />
      <AuthProvider><ProgressImportPrompt /><AnalyticsProvider><NavigationLoadingIndicator /><FeedbackLauncher fallback />{children}</AnalyticsProvider></AuthProvider></body>
    </html>
  );
}
