import { TopicPracticePage } from "@/features/practice/topic-practice-page";
import { getModule } from "@/lib/learning-content";
import { pageMetadata } from "@/lib/site-metadata";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const topic = slug.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  return pageMetadata(
    `/practice/topic/${encodeURIComponent(slug)}`,
    `${topic} SQL Practice Problems`,
    `Practice SQL questions about ${topic.toLowerCase()} with guided navigation and a browser-based SQLite editor.`,
  );
}

export default async function TopicPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ question?: string; fromLesson?: string }>;
}) {
  const [{ slug }, { question, fromLesson }] = await Promise.all([params, searchParams]);
  const module = fromLesson ? getModule(fromLesson) : undefined;
  const returnToLesson = module ? { id: module.lesson_id, title: module.title } : undefined;
  return <TopicPracticePage topicSlug={slug} initialQuestionId={question} returnToLesson={returnToLesson} />;
}
