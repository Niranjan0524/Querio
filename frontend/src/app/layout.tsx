import type { Metadata } from "next";
import { AuthProvider } from "@/features/account/auth-context";
import "./globals.css";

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
      <body><AuthProvider>{children}</AuthProvider></body>
    </html>
  );
}
