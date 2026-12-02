import { PracticeCataloguePage } from "@/features/problems/practice-catalogue-page";
import { getModule } from "@/lib/learning-content";

export default async function PracticePage({ searchParams }: { searchParams: Promise<{ fromLesson?: string }> }) {
  const { fromLesson } = await searchParams;
  const module = fromLesson ? getModule(fromLesson) : undefined;
  const returnToLesson = module ? { id: module.lesson_id, title: module.title } : undefined;
  return <PracticeCataloguePage returnToLesson={returnToLesson} />;
}
