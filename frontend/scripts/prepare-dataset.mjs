import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import initSqlJs from "sql.js";

const repositoryRoot = fileURLToPath(new URL("../../", import.meta.url));
const sourceDirectory = path.join(repositoryRoot, "datasets", "sql-practice-lab");
const frontendDirectory = path.join(repositoryRoot, "frontend");
const outputDirectory = path.join(
  repositoryRoot,
  "frontend",
  "public",
  "datasets",
  "sql-practice-lab",
  "v1",
);

const databasePath = path.join(sourceDirectory, "practice.sqlite");
const questionsPath = path.join(sourceDirectory, "reference-questions.json");
const companyQuestionsPath = path.join(repositoryRoot, "datasets", "company-question-bank.json");
const curatedQuestionsPath = path.join(repositoryRoot, "datasets", "curated-sql-questions.json");
const licensePath = path.join(sourceDirectory, "LICENSE");
const sqlJsPackagePath = path.join(frontendDirectory, "node_modules", "sql.js", "package.json");
const sqlJsLicensePath = path.join(frontendDirectory, "node_modules", "sql.js", "LICENSE");
const [database, questionsFile, companyQuestionsFile, curatedQuestionsFile, license, sqlJsPackageFile] = await Promise.all([
  readFile(databasePath),
  readFile(questionsPath, "utf8"),
  readFile(companyQuestionsPath, "utf8"),
  readFile(curatedQuestionsPath, "utf8"),
  readFile(licensePath),
  readFile(sqlJsPackagePath, "utf8"),
]);

const questionBank = JSON.parse(questionsFile);
const companyQuestionBank = JSON.parse(companyQuestionsFile);
const curatedQuestionBank = JSON.parse(curatedQuestionsFile);
const sqlJsPackage = JSON.parse(sqlJsPackageFile);
const require = createRequire(import.meta.url);
const sqlWasmPath = require.resolve("sql.js/dist/sql-wasm.wasm");
const wasmUrl = `/wasm/sql.js/${sqlJsPackage.version}/sql-wasm.wasm`;
const wasmOutputPath = path.join(
  frontendDirectory,
  "public",
  "wasm",
  "sql.js",
  sqlJsPackage.version,
  "sql-wasm.wasm",
);
const wasmSourcePath = path.join(frontendDirectory, "node_modules", "sql.js", "dist", "sql-wasm.wasm");
const wasmLicenseOutputPath = path.join(path.dirname(wasmOutputPath), "LICENSE");
if (questionBank.question_count !== questionBank.questions?.length) {
  throw new Error("Question count in reference-questions.json does not match its contents.");
}
if (!Array.isArray(companyQuestionBank.companies) || !Array.isArray(companyQuestionBank.questions)) {
  throw new Error("company-question-bank.json must include companies and questions arrays.");
}
if (companyQuestionBank.questions.length !== companyQuestionBank.companies.reduce((sum, company) => sum + company.question_count, 0)) {
  throw new Error("Company question counts do not match the question bank contents.");
}

const companyIds = new Set(companyQuestionBank.companies.map((company) => company.id));
const companyCounts = new Map(companyQuestionBank.companies.map((company) => [company.id, 0]));
const companySourceIds = new Set(companyQuestionBank.sources.map((source) => source.id));
const uniqueCompanyQuestionIds = new Set();
const sql = await initSqlJs({ locateFile: () => sqlWasmPath });
const companyQuestionDatabase = new sql.Database(new Uint8Array(database));
const availableCompanyTables = new Set(
  companyQuestionDatabase.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")[0]?.values.map(([name]) => String(name)) ?? [],
);

function validateCompanyQuery(question) {
  if (!/^\s*(SELECT|WITH)\b/i.test(question.solution_sql)) {
    throw new Error(`${question.id} must use a read-only SELECT query.`);
  }
  if (!Array.isArray(question.tables) || question.tables.some((table) => !availableCompanyTables.has(table))) {
    throw new Error(`${question.id} declares a table that is missing from the practice database.`);
  }
  if (!Array.isArray(question.source_ids) || question.source_ids.some((sourceId) => !companySourceIds.has(sourceId))) {
    throw new Error(`${question.id} references a source that is missing from company-question-bank.json.`);
  }

  const statements = companyQuestionDatabase.iterateStatements(question.solution_sql);
  const first = statements.next();
  if (first.done) throw new Error(`${question.id} contains no SQL statement.`);
  const statement = first.value;
  try {
    if (statement.getColumnNames().length === 0) {
      throw new Error(`${question.id} must return a result set.`);
    }
    while (statement.step()) { /* Execute to catch schema and runtime errors. */ }
  } finally {
    statement.free();
  }
  const second = statements.next();
  if (!second.done) {
    second.value.free();
    throw new Error(`${question.id} must contain exactly one SQL statement.`);
  }
}

function validateCuratedQuery(question) {
  if (!question.id || !question.title || !question.topic || !question.description || !question.hint) {
    throw new Error(`${question.id || "A curated question"} is missing required copy or identifiers.`);
  }
  if (!Array.isArray(question.tables) || question.tables.length === 0 || question.tables.some((table) => !availableCompanyTables.has(table))) {
    throw new Error(`${question.id} declares a table that is missing from the practice database.`);
  }
  if (!/^\s*(SELECT|WITH)\b/i.test(question.solution_sql)) {
    throw new Error(`${question.id} must use a read-only SELECT query.`);
  }

  const statements = companyQuestionDatabase.iterateStatements(question.solution_sql);
  const first = statements.next();
  if (first.done) throw new Error(`${question.id} contains no SQL statement.`);
  const statement = first.value;
  try {
    if (statement.getColumnNames().length === 0) {
      throw new Error(`${question.id} must return a result set.`);
    }
    while (statement.step()) { /* Execute to catch schema and runtime errors. */ }
  } finally {
    statement.free();
  }
  const second = statements.next();
  if (!second.done) {
    second.value.free();
    throw new Error(`${question.id} must contain exactly one SQL statement.`);
  }
}

function validateQuestionContent(question, label, requireTables = false) {
  if (!question.id || !question.title || !question.topic || !question.description?.trim() || !question.hint) {
    throw new Error(`${question.id || label} is missing required question content.`);
  }
  if (!Array.isArray(question.tables) || (requireTables && question.tables.length === 0) || question.tables.some((table) => !availableCompanyTables.has(table))) {
    throw new Error(`${question.id} declares a table that is missing from the practice database.`);
  }
  if (question.notes !== undefined && (!Array.isArray(question.notes) || question.notes.some((note) => typeof note !== "string" || !note.trim()))) {
    throw new Error(`${question.id} has invalid notes; notes must be a list of non-empty strings.`);
  }
}

try {
  for (const question of questionBank.questions) validateQuestionContent(question, "A reference question");
  for (const question of companyQuestionBank.questions) {
    if (uniqueCompanyQuestionIds.has(question.id)) {
      throw new Error(`Duplicate company question ID: ${question.id}`);
    }
    uniqueCompanyQuestionIds.add(question.id);
    if (!companyIds.has(question.company_id)) {
      throw new Error(`${question.id} references unknown company ${question.company_id}.`);
    }
    companyCounts.set(question.company_id, companyCounts.get(question.company_id) + 1);
    validateQuestionContent(question, "A company question", true);
    validateCompanyQuery(question);
  }
  for (const company of companyQuestionBank.companies) {
    if (companyCounts.get(company.id) !== company.question_count) {
      throw new Error(`${company.name} declares ${company.question_count} questions but has ${companyCounts.get(company.id)}.`);
    }
  }
  if (curatedQuestionBank.question_count !== curatedQuestionBank.questions?.length || curatedQuestionBank.question_count !== 60) {
    throw new Error("The curated question count must match the bank and equal 60.");
  }
  const curatedIds = new Set([...questionBank.questions.map((question) => question.id), ...companyQuestionBank.questions.map((question) => question.id)]);
  const curatedDifficultyCounts = new Map([["Medium", 0], ["Hard", 0]]);
  const curatedTopics = new Map();
  for (const question of curatedQuestionBank.questions) {
    if (curatedIds.has(question.id)) throw new Error(`Duplicate question ID: ${question.id}`);
    curatedIds.add(question.id);
    if (!curatedDifficultyCounts.has(question.difficulty)) {
      throw new Error(`${question.id} must be labeled Medium or Hard.`);
    }
    curatedDifficultyCounts.set(question.difficulty, curatedDifficultyCounts.get(question.difficulty) + 1);
    curatedTopics.set(question.topic, (curatedTopics.get(question.topic) ?? 0) + 1);
    validateQuestionContent(question, "A curated question", true);
    validateCuratedQuery(question);
  }
  if (curatedDifficultyCounts.get("Medium") !== 30 || curatedDifficultyCounts.get("Hard") !== 30) {
    throw new Error("The curated bank must contain exactly 30 Medium and 30 Hard questions.");
  }
  if ([...curatedTopics.values()].some((count) => count !== 4)) {
    throw new Error("Each curated question topic must have exactly four questions.");
  }
} finally {
  companyQuestionDatabase.close();
}

const source = questionBank.source;
if (!source?.repository || !source?.revision || !source?.license) {
  throw new Error("Question bank is missing source provenance metadata.");
}

const tableGroups = [
  {
    id: "banking-finance",
    name: "Banking and finance",
    tables: ["accounts", "applications", "bookings", "clicks", "customers", "logins", "transactions"],
  },
  {
    id: "employee-orders",
    name: "Employees and orders",
    tables: ["departments", "employees", "employees_archive", "order_items", "orders", "payments", "products", "salary_history"],
  },
];

const manifest = {
  dataset_id: "sql-practice-lab-v1",
  name: "SQL Practice Lab sample database",
  version: 1,
  dialect: "SQLite",
  database: {
    url: "/datasets/sql-practice-lab/v1/practice.sqlite",
    sha256: createHash("sha256").update(database).digest("hex"),
    table_count: tableGroups.reduce((count, group) => count + group.tables.length, 0),
    row_count: 1147,
    table_groups: tableGroups,
  },
  questions: {
    url: "/datasets/sql-practice-lab/v1/reference-questions.json",
    company_url: "/datasets/company-question-bank.json",
    curated_url: "/datasets/curated-sql-questions.json",
    count: questionBank.question_count + companyQuestionBank.questions.length + curatedQuestionBank.questions.length,
    reference_count: questionBank.question_count,
    company_count: companyQuestionBank.questions.length,
    curated_count: curatedQuestionBank.questions.length,
    source_revision: source.revision,
  },
  runtime: {
    engine: "sql.js",
    engine_version: sqlJsPackage.version,
    wasm_url: wasmUrl,
    license_url: `${path.posix.dirname(wasmUrl)}/LICENSE`,
  },
  source: {
    repository: source.repository,
    revision: source.revision,
    license: source.license,
    license_url: "/datasets/sql-practice-lab/v1/LICENSE",
  },
};

await mkdir(outputDirectory, { recursive: true });
await mkdir(path.dirname(wasmOutputPath), { recursive: true });
await Promise.all([
  copyFile(databasePath, path.join(outputDirectory, "practice.sqlite")),
  copyFile(questionsPath, path.join(outputDirectory, "reference-questions.json")),
  copyFile(companyQuestionsPath, path.join(frontendDirectory, "public", "datasets", "company-question-bank.json")),
  copyFile(curatedQuestionsPath, path.join(frontendDirectory, "public", "datasets", "curated-sql-questions.json")),
  copyFile(licensePath, path.join(outputDirectory, "LICENSE")),
  copyFile(wasmSourcePath, wasmOutputPath),
  copyFile(sqlJsLicensePath, wasmLicenseOutputPath),
  writeFile(path.join(outputDirectory, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`),
]);

console.log(
  `Prepared dataset v${manifest.version}: ${manifest.database.table_count} tables, ` +
    `${manifest.database.row_count} rows, ${manifest.questions.count} total practice questions.`,
);
