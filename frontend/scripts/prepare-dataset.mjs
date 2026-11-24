import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repositoryRoot = fileURLToPath(new URL("../../", import.meta.url));
const sourceDirectory = path.join(repositoryRoot, "datasets", "sql-practice-lab");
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
const licensePath = path.join(sourceDirectory, "LICENSE");
const [database, questionsFile, license] = await Promise.all([
  readFile(databasePath),
  readFile(questionsPath, "utf8"),
  readFile(licensePath),
]);

const questionBank = JSON.parse(questionsFile);
if (questionBank.question_count !== questionBank.questions?.length) {
  throw new Error("Question count in reference-questions.json does not match its contents.");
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
  source: {
    repository: source.repository,
    revision: source.revision,
    license: source.license,
    license_url: "/datasets/sql-practice-lab/v1/LICENSE",
  },
};

await mkdir(outputDirectory, { recursive: true });
await Promise.all([
  copyFile(databasePath, path.join(outputDirectory, "practice.sqlite")),
  copyFile(questionsPath, path.join(outputDirectory, "reference-questions.json")),
  copyFile(licensePath, path.join(outputDirectory, "LICENSE")),
  writeFile(path.join(outputDirectory, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`),
]);

console.log(
  `Prepared dataset v${manifest.version}: ${manifest.database.table_count} tables, ` +
    `${manifest.database.row_count} rows, ${manifest.questions.count} reference questions.`,
);
