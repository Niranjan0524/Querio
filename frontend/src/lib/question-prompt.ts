export interface SplitQuestionPrompt {
  descriptionHtml: string;
  tables: string[];
}

const TABLES_LABEL = /\s*<strong>Tables:<\/strong>\s*/i;

export function splitQuestionPrompt(promptHtml: string): SplitQuestionPrompt {
  const labelMatch = TABLES_LABEL.exec(promptHtml);
  if (!labelMatch || labelMatch.index === undefined) {
    return { descriptionHtml: promptHtml, tables: [] };
  }

  const descriptionHtml = promptHtml.slice(0, labelMatch.index).trim();
  const tableMarkup = promptHtml.slice(labelMatch.index + labelMatch[0].length);
  const tables = [...tableMarkup.matchAll(/<code>([\s\S]*?)<\/code>/gi)]
    .map((match) => match[1].replace(/<[^>]*>/g, "").trim())
    .filter(Boolean);

  return { descriptionHtml, tables };
}
