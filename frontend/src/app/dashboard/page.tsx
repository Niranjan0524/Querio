import { ProgressDashboard } from "@/features/progress/progress-dashboard";
import { privatePageMetadata } from "@/lib/site-metadata";

export const metadata = { ...privatePageMetadata, title: "Your Progress" };

export default function DashboardPage() {
  return <ProgressDashboard />;
}
