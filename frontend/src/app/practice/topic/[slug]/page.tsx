import { TopicPracticePage } from "@/features/practice/topic-practice-page";

export default async function TopicPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ question?: string }>;
}) {
  const [{ slug }, { question }] = await Promise.all([params, searchParams]);
  return <TopicPracticePage topicSlug={slug} initialQuestionId={question} />;
}
