import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { estimateDifficulty, topicSlug } from "@/features/problems/question-metadata";
import {
  mergeReferenceQuestionBank,
  type CompanyQuestionBankFile,
  type CuratedQuestionBankFile,
  type ReferenceQuestionBankFile,
  type PracticeCatalogueSeed,
  type PracticeQuestionSummary,
  type ReferenceQuestion,
  type ReferenceQuestionBank,
} from "@/lib/content";

let bankPromise: Promise<ReferenceQuestionBank> | undefined;

async function readDatasetJson<T>(relativePath: string): Promise<T> {
  const filePath = path.join(process.cwd(), "public", "datasets", relativePath);
  return JSON.parse(await readFile(filePath, "utf8")) as T;
}

export function getServerQuestionBank(): Promise<ReferenceQuestionBank> {
  bankPromise ??= Promise.all([
    readDatasetJson<ReferenceQuestionBankFile>("sql-practice-lab/v1/reference-questions.json"),
    readDatasetJson<CompanyQuestionBankFile>("company-question-bank.json"),
    readDatasetJson<CuratedQuestionBankFile>("curated-sql-questions.json"),
  ]).then(([reference, companies, curated]) => mergeReferenceQuestionBank(reference, companies, curated));
  return bankPromise;
}

export async function getPracticeCatalogueSeed(): Promise<PracticeCatalogueSeed> {
  const bank = await getServerQuestionBank();
  return {
    question_count: bank.question_count,
    questions: bank.questions.map((question) => ({
      id: question.id,
      source_index: question.source_index,
      topic: question.topic,
      title: question.title,
      description: question.description,
      difficulty: estimateDifficulty(question),
      ...(question.company ? { company: question.company } : {}),
    })),
  };
}

export async function getPracticeQuestionsForTopic(slug: string) {
  const bank = await getServerQuestionBank();
  return bank.questions.filter((question) => topicSlug(question.topic) === slug);
}
