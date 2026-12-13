import type { ReferenceQuestion } from "@/lib/content";

/**
 * Individual question routes are indexable only when their source content
 * includes a substantial prompt, a useful hint, input tables, and a reference
 * SQL answer. Topic and catalogue routes remain the broad discovery pages.
 */
export function isIndexablePracticeQuestion(question: ReferenceQuestion): boolean {
  const descriptionWords = question.description.trim().split(/\s+/).filter(Boolean).length;
  const hintWords = question.hint.trim().split(/\s+/).filter(Boolean).length;
  return descriptionWords >= 30
    && hintWords >= 10
    && question.tables.length > 0
    && question.solution_sql.trim().length >= 40;
}
