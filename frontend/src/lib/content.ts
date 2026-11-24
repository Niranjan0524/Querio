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
  prompt_html: string;
  hint: string;
  solution_sql: string;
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
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Unable to load reference questions (${response.status}).`);
  }
  return response.json() as Promise<ReferenceQuestionBank>;
}
