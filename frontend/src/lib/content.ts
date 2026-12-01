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
  prompt_html: string;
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

export interface ReferenceQuestionBank {
  source: {
    repository: string;
    revision: string;
    license: string;
  };
  question_count: number;
  questions: ReferenceQuestion[];
}

interface CompanyQuestionBankFile {
  companies: Array<{ id: string; name: string; focus: string; question_count: number }>;
  questions: Array<{
    id: string;
    company_id: string;
    title: string;
    topic: string;
    difficulty: "Easy" | "Medium" | "Hard";
    tables: string[];
    prompt: string;
    hint: string;
    solution_sql: string;
  }>;
}

const manifestUrl = "/datasets/sql-practice-lab/v1/manifest.json";

export async function loadDatasetManifest(): Promise<DatasetManifest> {
  const response = await fetch(manifestUrl);
  if (!response.ok) {
    throw new Error(`Unable to load dataset manifest (${response.status}).`);
  }
  return response.json() as Promise<DatasetManifest>;
}

export async function loadReferenceQuestionBank(
  url = "/datasets/sql-practice-lab/v1/reference-questions.json",
): Promise<ReferenceQuestionBank> {
  const [response, companyResponse] = await Promise.all([
    fetch(url),
    fetch("/datasets/company-question-bank.json"),
  ]);
  if (!response.ok) {
    throw new Error(`Unable to load reference questions (${response.status}).`);
  }
  if (!companyResponse.ok) {
    throw new Error(`Unable to load company question sets (${companyResponse.status}).`);
  }

  const bank = await response.json() as ReferenceQuestionBank;
  const companyBank = await companyResponse.json() as CompanyQuestionBankFile;
  const companyById = new Map(companyBank.companies.map((company) => [company.id, company]));
  const companyQuestions: ReferenceQuestion[] = companyBank.questions.map((question, index) => {
    const company = companyById.get(question.company_id);
    if (!company) throw new Error(`Unknown company "${question.company_id}" in the company question bank.`);
    const tableList = question.tables.map((table) => `<code>${table}</code>`).join(", ");
    return {
      id: question.id,
      source_index: bank.question_count + index + 1,
      topic: question.topic,
      title: question.title,
      difficulty: question.difficulty,
      prompt_html: `${question.prompt} <strong>Tables:</strong> ${tableList}`,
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

  return {
    ...bank,
    question_count: bank.question_count + companyQuestions.length,
    questions: [...bank.questions, ...companyQuestions],
  };
}
