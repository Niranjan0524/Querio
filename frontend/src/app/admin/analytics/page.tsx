import { AdminAnalyticsPage } from "@/features/analytics/admin-analytics-page";
import { privatePageMetadata } from "@/lib/site-metadata";

export const metadata = { ...privatePageMetadata, title: "Analytics" };

export default function Page() {
  return <AdminAnalyticsPage />;
}
