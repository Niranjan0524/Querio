import { TopicPracticePage } from "@/features/practice/topic-practice-page";

export default async function TopicPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <TopicPracticePage topicSlug={slug} />;
}
