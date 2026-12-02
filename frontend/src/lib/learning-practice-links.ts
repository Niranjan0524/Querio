const lessonPracticeTopics: Record<string, string[]> = {
  "sql-and-relational-data": ["Basics and filtering"],
  "your-first-queries": ["Basics and filtering"],
  "filtering-rows": ["Basics and filtering", "Top 100 - Anti-joins and missing data"],
  "sorting-and-result-shape": ["Basics and filtering", "Top 100 - Ranking and Top-N"],
  "expressions-and-conditional-logic": ["CASE WHEN", "Conditional aggregation"],
  "dates-text-and-numbers": ["Dates", "Dates and time", "Top 100 - Dates and time"],
  aggregation: ["Aggregates", "GROUP BY and HAVING", "Top 100 - Aggregation and HAVING"],
  joins: ["Joins", "Top 100 - Joins and self-joins"],
  "combining-query-results": ["Top 100 - Membership and set logic"],
  subqueries: ["Subqueries and CTEs", "Top 100 - Above-average and subqueries"],
  "common-table-expressions": ["Subqueries and CTEs", "Top 100 - Above-average and subqueries"],
  "window-functions": ["Window functions", "Ranking and Top-N", "Top 100 - Window functions"],
  "interview-query-patterns": ["Core interview patterns", "Interview scenarios", "Bonus drills (mixed difficulty)"],
};

export function getPracticeTopicsForLesson(lessonId: string) {
  return lessonPracticeTopics[lessonId] ?? [];
}

export function getPracticeTopicSlug(topic: string) {
  return topic.toLocaleLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
