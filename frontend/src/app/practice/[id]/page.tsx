import { PracticeSession } from "@/features/practice/practice-session";

export default async function PracticeQuestionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PracticeSession questionId={id} />;
}
