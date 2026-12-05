import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AuthProvider } from "@/features/account/auth-context";
import { AnalyticsProvider } from "@/features/analytics/analytics-provider";
import { NavigationLoadingIndicator } from "@/components/navigation-loading-indicator";
import { ProgressImportPrompt } from "@/features/progress/progress-import-prompt";
import "./globals.css";
import "@/features/analytics/analytics.css";
import "@/features/progress/progress-import-prompt.css";
import { Analytics } from "@vercel/analytics/next"

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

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
    <html lang="en" data-theme="dark">
      <body className={`${geist.variable} ${geistMono.variable}`}>
       <Analytics />
      <AuthProvider><ProgressImportPrompt /><AnalyticsProvider><NavigationLoadingIndicator />{children}</AnalyticsProvider></AuthProvider></body>
    </html>
  );
}
