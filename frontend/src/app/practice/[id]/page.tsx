import { PracticeSession } from "@/features/practice/practice-session";
import { pageMetadata } from "@/lib/site-metadata";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return pageMetadata(
    `/practice/${encodeURIComponent(id)}`,
    "SQL Interview Practice Question",
    "Solve a SQL interview-style question in Querio's free browser-based SQLite workspace.",
  );
}

export default async function PracticeQuestionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PracticeSession questionId={id} />;
}
