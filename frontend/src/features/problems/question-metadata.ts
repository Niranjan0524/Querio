import type { ReferenceQuestion } from "@/lib/content";

export type EstimatedDifficulty = "Easy" | "Medium" | "Hard";

export function estimateDifficulty(question: Pick<ReferenceQuestion, "difficulty"> & Partial<Pick<ReferenceQuestion, "solution_sql">>): EstimatedDifficulty {
  if (question.difficulty) return question.difficulty;
  const sql = question.solution_sql?.toLocaleUpperCase() ?? "";
  const joins = (sql.match(/\bJOIN\b/g) ?? []).length;
  if (/\bOVER\s*\(|\bWITH\s+\w+\s+AS\b|\bRECURSIVE\b|\bEXISTS\b|\bINTERSECT\b|\bEXCEPT\b/.test(sql) || joins >= 2 || /\(\s*SELECT\b/.test(sql)) return "Hard";
  if (joins > 0 || /\bGROUP\s+BY\b|\bHAVING\b|\bCASE\b|\bUNION\b|\b(COUNT|SUM|AVG|MIN|MAX)\s*\(/.test(sql)) return "Medium";
  return "Easy";
}

export function topicSlug(topic: string) {
  return topic.toLocaleLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
