import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import { AuthProvider } from "@/features/account/auth-context";
import { AnalyticsProvider } from "@/features/analytics/analytics-provider";
import { LiveLearnerPresenceProvider } from "@/features/presence/live-learner-presence";
import { NavigationLoadingIndicator } from "@/components/navigation-loading-indicator";
import { ProgressImportPrompt } from "@/features/progress/progress-import-prompt";
import "./globals.css";
import "@/features/analytics/analytics.css";
import "@/features/progress/progress-import-prompt.css";
import { Analytics } from "@vercel/analytics/next"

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

export const metadata: Metadata = {
  title: "Querio — SQL Practice",
  description: "Practice SQL for technical interviews and online assessments.",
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
      </head>
      <body className={`${geist.variable} ${geistMono.variable}`}>
       <Analytics />
      <LiveLearnerPresenceProvider><AuthProvider><ProgressImportPrompt /><AnalyticsProvider><NavigationLoadingIndicator />{children}</AnalyticsProvider></AuthProvider></LiveLearnerPresenceProvider></body>
    </html>
  );
}
