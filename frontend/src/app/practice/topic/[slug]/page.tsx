import { TopicPracticePage } from "@/features/practice/topic-practice-page";
import { getModule } from "@/lib/learning-content";

export default async function TopicPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ question?: string; fromLesson?: string }>;
}) {
  const [{ slug }, { question, fromLesson }] = await Promise.all([params, searchParams]);
  const module = fromLesson ? getModule(fromLesson) : undefined;
  const returnToLesson = module ? { id: module.lesson_id, title: module.title } : undefined;
  return <TopicPracticePage topicSlug={slug} initialQuestionId={question} returnToLesson={returnToLesson} />;
}
