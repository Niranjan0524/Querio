import type { MetadataRoute } from "next";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { courseModules, glossaryTerms } from "@/lib/learning-content";
import { topicSlug } from "@/features/problems/question-metadata";
import { siteOrigin } from "@/lib/site-metadata";

interface QuestionTopicFile {
  questions: Array<{ topic: string }>;
}

async function getPracticeTopicSlugs() {
  const datasetDirectory = path.join(process.cwd(), "public", "datasets");
  const files = [
    path.join(datasetDirectory, "sql-practice-lab", "v1", "reference-questions.json"),
    path.join(datasetDirectory, "company-question-bank.json"),
    path.join(datasetDirectory, "curated-sql-questions.json"),
  ];
  const questionFiles = await Promise.all(files.map(async (file) =>
    JSON.parse(await readFile(file, "utf8")) as QuestionTopicFile,
  ));
  return [...new Set(questionFiles.flatMap((file) => file.questions.map(({ topic }) => topicSlug(topic))))]
    .filter(Boolean);
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const topics = await getPracticeTopicSlugs();
  const publicPages: MetadataRoute.Sitemap = [
    { url: siteOrigin, changeFrequency: "weekly", priority: 1 },
    { url: new URL("/learn", siteOrigin).toString(), changeFrequency: "weekly", priority: 0.9 },
    { url: new URL("/practice", siteOrigin).toString(), changeFrequency: "weekly", priority: 0.9 },
    ...courseModules.map((module) => ({
      url: new URL(`/learn/${encodeURIComponent(module.lesson_id)}`, siteOrigin).toString(),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    ...glossaryTerms.map((term) => ({
      url: new URL(`/learn/glossary/${encodeURIComponent(term.id)}`, siteOrigin).toString(),
      changeFrequency: "yearly" as const,
      priority: 0.4,
    })),
    ...topics.map((slug) => ({
      url: new URL(`/practice/topic/${encodeURIComponent(slug)}`, siteOrigin).toString(),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];

  return publicPages;
}
