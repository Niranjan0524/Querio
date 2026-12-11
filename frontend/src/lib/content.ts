import { promptMarkupToText, splitQuestionPrompt } from "@/lib/question-prompt";

export interface DatasetTableGroup {
  id: string;
  name: string;
  tables: string[];
}

export interface DatasetManifest {
  dataset_id: string;
  name: string;
  version: number;
  dialect: "SQLite";
  database: {
    url: string;
    sha256: string;
    table_count: number;
    row_count: number;
    table_groups: DatasetTableGroup[];
  };
  questions: {
    url: string;
    count: number;
    source_revision: string;
    company_url?: string;
    curated_url?: string;
    reference_count?: number;
    company_count?: number;
    curated_count?: number;
  };
  runtime: {
    engine: "sql.js";
    engine_version: string;
    wasm_url: string;
    license_url: string;
  };
  source: {
    repository: string;
    revision: string;
    license: string;
    license_url: string;
  };
}

export interface ReferenceQuestion {
  id: string;
  source_index: number;
  topic: string;
  title: string;
  difficulty?: "Easy" | "Medium" | "Hard";
  description: string;
  notes: string[];
  tables: string[];
  hint: string;
  solution_sql: string;
  company?: {
    id: string;
    name: string;
    focus: string;
  };
  evaluation: {
    require_row_order: boolean;
    tolerate_order_difference: boolean;
    top_100: boolean;
    newly_added: boolean;
  };
}

export interface ReferenceQuestionBankFile {
  source: ReferenceQuestionBank["source"];
  question_count: number;
  questions: Array<{
    id: string;
    source_index: number;
    topic: string;
    title: string;
    difficulty?: "Easy" | "Medium" | "Hard";
    description: string;
    notes?: string[];
    tables: string[];
    hint: string;
    solution_sql: string;
    evaluation: ReferenceQuestion["evaluation"];
  }>;
}

export interface ReferenceQuestionBank {
  source: {
    repository: string;
    revision: string;
    license: string;
  };
  question_count: number;
  questions: ReferenceQuestion[];
}

export function normalizeReferenceQuestion(question: ReferenceQuestion): ReferenceQuestion {
  const legacyPrompt = (question as ReferenceQuestion & { prompt_html?: string }).prompt_html;
  const legacyParts = legacyPrompt ? splitQuestionPrompt(legacyPrompt) : { descriptionHtml: "", tables: [] };
  return {
    ...question,
    description: question.description || promptMarkupToText(legacyParts.descriptionHtml) || question.title,
    notes: Array.isArray(question.notes) ? question.notes : [],
    tables: Array.isArray(question.tables) ? question.tables : legacyParts.tables,
  };
}

export interface PracticeQuestionSummary {
  id: string;
  source_index: number;
  topic: string;
  title: string;
  description: string;
  difficulty: "Easy" | "Medium" | "Hard";
  company?: ReferenceQuestion["company"];
}

export interface PracticeCatalogueSeed {
  question_count: number;
  questions: PracticeQuestionSummary[];
}

export interface CompanyQuestionBankFile {
  companies: Array<{ id: string; name: string; focus: string; question_count: number }>;
  questions: Array<{
    id: string;
    company_id: string;
    title: string;
    topic: string;
    difficulty: "Easy" | "Medium" | "Hard";
    tables: string[];
    description: string;
    notes?: string[];
    hint: string;
    solution_sql: string;
  }>;
}

export interface CuratedQuestionBankFile {
  question_count: number;
  questions: Array<{
    id: string;
    title: string;
    topic: string;
    difficulty: "Medium" | "Hard";
    tables: string[];
    description: string;
    notes?: string[];
    hint: string;
    solution_sql: string;
  }>;
}

const manifestUrl = "/datasets/sql-practice-lab/v1/manifest.json";
const defaultQuestionBankUrl = "/datasets/sql-practice-lab/v1/reference-questions.json";
let questionBankPromise: Promise<ReferenceQuestionBank> | undefined;

export async function loadDatasetManifest(): Promise<DatasetManifest> {
  const response = await fetch(manifestUrl);
  if (!response.ok) {
    throw new Error(`Unable to load dataset manifest (${response.status}).`);
  }
  return response.json() as Promise<DatasetManifest>;
}

export function loadReferenceQuestionBank(url = defaultQuestionBankUrl): Promise<ReferenceQuestionBank> {
  if (url !== defaultQuestionBankUrl) return fetchReferenceQuestionBank(url);
  questionBankPromise ??= fetchReferenceQuestionBank(url).catch((error: unknown) => {
    questionBankPromise = undefined;
    throw error;
  });
  return questionBankPromise;
}

async function fetchReferenceQuestionBank(url: string): Promise<ReferenceQuestionBank> {
  const [response, companyResponse, curatedResponse] = await Promise.all([
    fetch(url),
    fetch("/datasets/company-question-bank.json"),
    fetch("/datasets/curated-sql-questions.json"),
  ]);
  if (!response.ok) {
    throw new Error(`Unable to load reference questions (${response.status}).`);
  }
  if (!companyResponse.ok) {
    throw new Error(`Unable to load company question sets (${companyResponse.status}).`);
  }
  if (!curatedResponse.ok) {
    throw new Error(`Unable to load curated practice questions (${curatedResponse.status}).`);
  }

  const sourceBank = await response.json() as ReferenceQuestionBankFile;
  const companyBank = await companyResponse.json() as CompanyQuestionBankFile;
  const curatedBank = await curatedResponse.json() as CuratedQuestionBankFile;
  return mergeReferenceQuestionBank(sourceBank, companyBank, curatedBank);
}

export function mergeReferenceQuestionBank(
  bank: ReferenceQuestionBankFile,
  companyBank: CompanyQuestionBankFile,
  curatedBank: CuratedQuestionBankFile,
): ReferenceQuestionBank {
  if (curatedBank.question_count !== curatedBank.questions.length) {
    throw new Error("The curated question count does not match its contents.");
  }
  const referenceQuestions: ReferenceQuestion[] = bank.questions.map((question) => {
    return normalizeReferenceQuestion({
      id: question.id,
      source_index: question.source_index,
      topic: question.topic,
      title: question.title,
      ...(question.difficulty ? { difficulty: question.difficulty } : {}),
      description: question.description,
      notes: question.notes ?? [],
      tables: question.tables,
      hint: question.hint,
      solution_sql: question.solution_sql,
      evaluation: question.evaluation,
    });
  });
  const companyById = new Map(companyBank.companies.map((company) => [company.id, company]));
  const companyQuestions: ReferenceQuestion[] = companyBank.questions.map((question, index) => {
    const company = companyById.get(question.company_id);
    if (!company) throw new Error(`Unknown company "${question.company_id}" in the company question bank.`);
    return {
      id: question.id,
      source_index: bank.question_count + index + 1,
      topic: question.topic,
      title: question.title,
      difficulty: question.difficulty,
      description: question.description,
      notes: question.notes ?? [],
      tables: question.tables,
      hint: question.hint,
      solution_sql: question.solution_sql,
      company: { id: company.id, name: company.name, focus: company.focus },
      evaluation: {
        require_row_order: false,
        tolerate_order_difference: true,
        top_100: false,
        newly_added: true,
      },
    };
  });
  const curatedQuestions: ReferenceQuestion[] = curatedBank.questions.map((question, index) => {
    return {
      id: question.id,
      source_index: bank.question_count + companyQuestions.length + index + 1,
      topic: question.topic,
      title: question.title,
      difficulty: question.difficulty,
      description: question.description,
      notes: question.notes ?? [],
      tables: question.tables,
      hint: question.hint,
      solution_sql: question.solution_sql,
      evaluation: {
        require_row_order: false,
        tolerate_order_difference: true,
        top_100: false,
        newly_added: true,
      },
    };
  });

  return {
    ...bank,
    question_count: bank.question_count + companyQuestions.length + curatedQuestions.length,
    questions: [...referenceQuestions, ...companyQuestions, ...curatedQuestions],
  };
}
