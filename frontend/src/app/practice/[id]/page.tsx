import { PracticeSession } from "@/features/practice/practice-session";
import { pageMetadata } from "@/lib/site-metadata";
import { notFound } from "next/navigation";
import { getServerQuestionBank } from "@/lib/server-question-bank";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bank = await getServerQuestionBank();
  const question = bank.questions.find((item) => item.id === id);
  if (!question) return {};
  const prompt = question.prompt_html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return pageMetadata(
    `/practice/${encodeURIComponent(id)}`,
    `${question.title}: SQL Practice Question`,
    `${question.topic} SQL challenge. ${prompt}`.slice(0, 160),
  );
}

export default async function PracticeQuestionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bank = await getServerQuestionBank();
  const question = bank.questions.find((item) => item.id === id);
  if (!question) notFound();
  return <PracticeSession key={id} questionId={id} initialQuestion={question} questionCount={bank.question_count} />;
}
