import { PracticeCataloguePage } from "@/features/problems/practice-catalogue-page";
import { getModule } from "@/lib/learning-content";
import { pageMetadata } from "@/lib/site-metadata";
import { getPracticeCatalogueSeed } from "@/lib/server-question-bank";

export const metadata = pageMetadata(
  "/practice",
  "Free SQL Practice Questions by Topic",
  "Practice SQL online with free questions organized by topic and difficulty. Write queries in Querio's browser-based SQLite editor and check your results.",
);

export default async function PracticePage({ searchParams }: { searchParams: Promise<{ fromLesson?: string }> }) {
  const [{ fromLesson }, initialBank] = await Promise.all([searchParams, getPracticeCatalogueSeed()]);
  const module = fromLesson ? getModule(fromLesson) : undefined;
  const returnToLesson = module ? { id: module.lesson_id, title: module.title } : undefined;
  return <PracticeCataloguePage initialBank={initialBank} returnToLesson={returnToLesson} />;
}
