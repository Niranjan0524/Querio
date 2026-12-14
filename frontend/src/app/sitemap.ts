import type { MetadataRoute } from "next";
import { courseModules, glossaryTerms } from "@/lib/learning-content";
import { topicSlug } from "@/features/problems/question-metadata";
import { canonicalUrl, siteOrigin } from "@/lib/site-metadata";
import { getServerQuestionBank } from "@/lib/server-question-bank";
import { isIndexablePracticeQuestion } from "@/lib/practice-indexing";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const bank = await getServerQuestionBank();
  const topics = [...new Set(bank.questions.map((question) => topicSlug(question.topic)))].filter(Boolean);
  const publicPages: MetadataRoute.Sitemap = [
    { url: siteOrigin, changeFrequency: "weekly", priority: 1 },
    { url: new URL("/learn", siteOrigin).toString(), changeFrequency: "weekly", priority: 0.9 },
    { url: new URL("/practice", siteOrigin).toString(), changeFrequency: "weekly", priority: 0.9 },
    { url: new URL("/sql-compiler", siteOrigin).toString(), changeFrequency: "monthly", priority: 0.9 },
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
    ...bank.questions.filter(isIndexablePracticeQuestion).map((question) => ({
      url: new URL(`/practice/${encodeURIComponent(question.id)}`, siteOrigin).toString(),
      changeFrequency: "yearly" as const,
      priority: 0.5,
    })),
  ];

  const uniquePages = new Map<string, MetadataRoute.Sitemap[number]>();
  for (const page of publicPages) {
    const url = canonicalUrl(page.url);
    if (!uniquePages.has(url)) uniquePages.set(url, { ...page, url });
  }
  return [...uniquePages.values()];
}
