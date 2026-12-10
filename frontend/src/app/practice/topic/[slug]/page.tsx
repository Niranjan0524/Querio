import { TopicPracticePage } from "@/features/practice/topic-practice-page";
import { getModule } from "@/lib/learning-content";
import { pageMetadata } from "@/lib/site-metadata";
import { notFound } from "next/navigation";
import { getPracticeQuestionsForTopic } from "@/lib/server-question-bank";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const questions = await getPracticeQuestionsForTopic(slug);
  if (!questions.length) return {};
  const topic = questions[0].topic;
  return pageMetadata(
    `/practice/topic/${encodeURIComponent(slug)}`,
    `${topic} SQL Practice Problems`,
    `Solve ${questions.length} SQL questions about ${topic.toLowerCase()}. Practice query patterns in a free browser-based SQLite editor.`,
  );
}

export default async function TopicPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ question?: string; fromLesson?: string }>;
}) {
  const [{ slug }, { question, fromLesson }] = await Promise.all([params, searchParams]);
  const questions = await getPracticeQuestionsForTopic(slug);
  if (!questions.length) notFound();
  const module = fromLesson ? getModule(fromLesson) : undefined;
  const returnToLesson = module ? { id: module.lesson_id, title: module.title } : undefined;
  return <TopicPracticePage key={slug} topicSlug={slug} initialQuestions={questions} initialQuestionId={question} returnToLesson={returnToLesson} />;
}
