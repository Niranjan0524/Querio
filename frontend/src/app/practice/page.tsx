import { PracticeCataloguePage } from "@/features/problems/practice-catalogue-page";
import { getModule } from "@/lib/learning-content";
import { pageMetadata } from "@/lib/site-metadata";

export const metadata = pageMetadata(
  "/practice",
  "SQL Practice Problems for Interviews",
  "Browse SQL interview questions by topic and difficulty. Practice queries in a free SQLite editor and check your results in the browser.",
);

export default async function PracticePage({ searchParams }: { searchParams: Promise<{ fromLesson?: string }> }) {
  const { fromLesson } = await searchParams;
  const module = fromLesson ? getModule(fromLesson) : undefined;
  const returnToLesson = module ? { id: module.lesson_id, title: module.title } : undefined;
  return <PracticeCataloguePage returnToLesson={returnToLesson} />;
}
