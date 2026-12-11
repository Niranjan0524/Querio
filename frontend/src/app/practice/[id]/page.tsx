import { PracticeSession } from "@/features/practice/practice-session";
import { pageMetadata } from "@/lib/site-metadata";
import { notFound } from "next/navigation";
import { getServerQuestionBank } from "@/lib/server-question-bank";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bank = await getServerQuestionBank();
  const question = bank.questions.find((item) => item.id === id);
  if (!question) return {};
  const prompt = question.description.replace(/\s+/g, " ").trim();
  return pageMetadata(
    `/practice/${encodeURIComponent(id)}`,
    `${question.title}: SQL Practice Question`,
    `${question.topic} SQL challenge. ${prompt}`.slice(0, 160),
  );
}

export default async function PracticeQuestionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bank = await getServerQuestionBank();
  const questionIndex = bank.questions.findIndex((item) => item.id === id);
  const question = bank.questions[questionIndex];
  if (!question) notFound();
  return <PracticeSession
    key={id}
    initialQuestion={question}
    questionCount={bank.question_count}
    questionIndex={questionIndex}
    previousQuestionId={bank.questions[questionIndex - 1]?.id}
    nextQuestionId={bank.questions[questionIndex + 1]?.id}
  />;
}
