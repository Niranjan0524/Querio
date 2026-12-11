import type { ReactNode } from "react";
import { Inter } from "next/font/google";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });

export default function PracticeLayout({ children }: { children: ReactNode }) {
  return <div className={inter.variable}>{children}</div>;
}
