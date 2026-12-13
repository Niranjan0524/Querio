import { PracticeSession } from "@/features/practice/practice-session";
import { pageMetadata } from "@/lib/site-metadata";
import { notFound } from "next/navigation";
import { getServerQuestionBank } from "@/lib/server-question-bank";
import { isIndexablePracticeQuestion } from "@/lib/practice-indexing";
import { topicSlug } from "@/features/problems/question-metadata";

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
    isIndexablePracticeQuestion(question),
  );
}

export default async function PracticeQuestionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bank = await getServerQuestionBank();
  const questionIndex = bank.questions.findIndex((item) => item.id === id);
  const question = bank.questions[questionIndex];
  if (!question) notFound();
  const relatedQuestions = bank.questions
    .map((candidate, index) => ({ candidate, distance: Math.abs(index - questionIndex) }))
    .filter(({ candidate }) => candidate.id !== id && candidate.topic === question.topic)
    .sort((left, right) => left.distance - right.distance)
    .slice(0, 3)
    .map(({ candidate }) => ({ id: candidate.id, title: candidate.title }));
  return <PracticeSession
    key={id}
    initialQuestion={question}
    questionCount={bank.question_count}
    questionIndex={questionIndex}
    previousQuestionId={bank.questions[questionIndex - 1]?.id}
    nextQuestionId={bank.questions[questionIndex + 1]?.id}
    relatedQuestions={relatedQuestions}
    relatedTopicHref={`/practice/topic/${encodeURIComponent(topicSlug(question.topic))}`}
    relatedTopicName={question.topic}
  />;
}
