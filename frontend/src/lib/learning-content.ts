import { readFile } from "node:fs/promises";
import path from "node:path";
import course from "../../content/learn/course.json";
import glossary from "../../content/learn/glossary.json";

export interface CourseModule {
  id: string;
  title: string;
  order: number;
  description: string;
  lesson_id: string;
  estimated_minutes: number;
  status: "ready" | "draft";
  prerequisites: string[];
}

export interface LessonBlock {
  type: "markdown" | "callout" | "sql_example" | "sql_reference" | "syntax" | "exercise";
  content?: string;
  title?: string;
  tone?: string;
  dialect?: string;
  dataset_version?: string;
  tables?: string[];
  query?: string;
  syntax?: string;
  explanation?: string;
  output?: { columns: string[]; rows: (string | number | boolean | null)[][]; truncated: boolean };
  prompt?: string;
  hints?: string[];
}

export interface Lesson {
  id: string;
  title: string;
  summary: string;
  prerequisites: string[];
  learning_goals: string[];
  sections: { id: string; title: string; blocks: LessonBlock[] }[];
}

export interface CourseIndexModule extends CourseModule {
  subtopics: { id: string; title: string }[];
}

export const courseModules = (course.modules as CourseModule[]).filter((module) => module.status === "ready");
export const glossaryTerms = glossary.terms as { id: string; term: string; definition: string; related_terms: string[] }[];

export function getModule(slug: string) {
  return courseModules.find((module) => module.lesson_id === slug);
}

export async function getLesson(slug: string): Promise<Lesson | null> {
  if (!getModule(slug)) return null;
  try {
    const file = path.join(process.cwd(), "content", "learn", "lessons", `${slug}.json`);
    return JSON.parse(await readFile(file, "utf8")) as Lesson;
  } catch {
    return null;
  }
}

export async function getCourseIndex(): Promise<CourseIndexModule[]> {
  return Promise.all(courseModules.map(async (module) => {
    const lesson = await getLesson(module.lesson_id);
    return { ...module, subtopics: lesson?.sections.map(({ id, title }) => ({ id, title })) ?? [] };
  }));
}

export function getGlossaryTerm(id: string) {
  return glossaryTerms.find((term) => term.id === id);
}
