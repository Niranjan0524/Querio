import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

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
const licensePath = path.join(sourceDirectory, "LICENSE");
const sqlJsPackagePath = path.join(frontendDirectory, "node_modules", "sql.js", "package.json");
const sqlJsLicensePath = path.join(frontendDirectory, "node_modules", "sql.js", "LICENSE");
const [database, questionsFile, companyQuestionsFile, license, sqlJsPackageFile] = await Promise.all([
  readFile(databasePath),
  readFile(questionsPath, "utf8"),
  readFile(companyQuestionsPath, "utf8"),
  readFile(licensePath),
  readFile(sqlJsPackagePath, "utf8"),
]);

const questionBank = JSON.parse(questionsFile);
const companyQuestionBank = JSON.parse(companyQuestionsFile);
const sqlJsPackage = JSON.parse(sqlJsPackageFile);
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
    count: questionBank.question_count,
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
  copyFile(licensePath, path.join(outputDirectory, "LICENSE")),
  copyFile(wasmSourcePath, wasmOutputPath),
  copyFile(sqlJsLicensePath, wasmLicenseOutputPath),
  writeFile(path.join(outputDirectory, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`),
]);

console.log(
  `Prepared dataset v${manifest.version}: ${manifest.database.table_count} tables, ` +
    `${manifest.database.row_count} rows, ${manifest.questions.count} reference questions.`,
);
