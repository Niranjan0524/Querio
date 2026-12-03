import { readFile } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import initSqlJs from "sql.js";

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(frontendRoot, "..");
const lessonRoot = path.join(frontendRoot, "content", "learn", "lessons");
const failures = [];
const require = createRequire(import.meta.url);
const wasmPath = require.resolve("sql.js/dist/sql-wasm.wasm");

async function readJson(file) {
  return JSON.parse(await readFile(file, "utf8"));
}

function collectStrings(value, output = []) {
  if (typeof value === "string") output.push(value);
  else if (Array.isArray(value)) value.forEach((item) => collectStrings(item, output));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => collectStrings(item, output));
  return output;
}

function valuesMatch(actual, expected) {
  if (typeof actual === "number" && typeof expected === "number") {
    return Math.abs(actual - expected) <= 1e-9 * Math.max(1, Math.abs(actual), Math.abs(expected));
  }
  return actual === expected;
}

function runOneStatement(database, sql) {
  const statements = database.iterateStatements(sql);
  const first = statements.next();
  if (first.done) throw new Error("Query contains no SQL statement.");
  const statement = first.value;
  const columns = statement.getColumnNames();
  const rows = [];
  try {
    while (statement.step()) rows.push(statement.get());
  } finally {
    statement.free();
  }
  const second = statements.next();
  if (!second.done) {
    second.value.free();
    throw new Error("Lesson examples must contain one SQL statement.");
  }
  return { columns, rows };
}

const course = await readJson(path.join(frontendRoot, "content", "learn", "course.json"));
const glossary = await readJson(path.join(frontendRoot, "content", "learn", "glossary.json"));
const practiceLinks = await readJson(path.join(frontendRoot, "content", "learn", "practice-links.json"));
const questionBank = await readJson(path.join(repoRoot, "datasets", "sql-practice-lab", "reference-questions.json"));
const lessonIds = new Set();
const glossaryIds = new Set(glossary.terms.map((term) => term.id));
const practiceTopicNames = new Set(questionBank.questions.map((question) => question.topic));
const allLessons = [];

for (const module of course.modules) {
  if (module.status !== "ready") continue;
  if (lessonIds.has(module.lesson_id)) failures.push(`Duplicate lesson route: ${module.lesson_id}`);
  lessonIds.add(module.lesson_id);
  try {
    const lesson = await readJson(path.join(lessonRoot, `${module.lesson_id}.json`));
    if (lesson.id !== module.lesson_id) failures.push(`${module.lesson_id}: lesson id does not match the course map.`);
    const sectionIds = new Set();
    for (const section of lesson.sections) {
      if (sectionIds.has(section.id)) failures.push(`${module.lesson_id}: duplicate section anchor ${section.id}.`);
      sectionIds.add(section.id);
      let syntaxReady = false;
      for (const block of section.blocks) {
        if (block.type === "syntax") syntaxReady = true;
        else if (block.type === "sql_example" || block.type === "sql_reference") {
          if (!syntaxReady) failures.push(`${module.lesson_id} / ${section.title}: show SQL syntax before “${block.title}”.`);
          syntaxReady = false;
        }
      }
    }
    allLessons.push({ module, lesson });
  } catch (error) {
    failures.push(`${module.lesson_id}: ${error instanceof Error ? error.message : "lesson file could not be read."}`);
  }
}

if (lessonIds.size !== course.modules.filter((module) => module.status === "ready").length) {
  failures.push("The course map contains duplicate ready lesson routes.");
}

for (const { module, lesson } of allLessons) {
  for (const text of collectStrings(lesson)) {
    for (const [, termId] of text.matchAll(/\]\(\/learn\/glossary\/([a-z0-9-]+)\)/g)) {
      if (!glossaryIds.has(termId)) failures.push(`${module.lesson_id}: glossary link points to missing term ${termId}.`);
    }
  }
}

for (const [lessonId, topics] of Object.entries(practiceLinks)) {
  if (!lessonIds.has(lessonId)) failures.push(`Practice links refer to missing lesson ${lessonId}.`);
  for (const topic of topics) {
    if (!practiceTopicNames.has(topic)) failures.push(`${lessonId}: practice topic “${topic}” does not exist in the question bank.`);
  }
}

const sql = await initSqlJs({ locateFile: () => wasmPath });
const databaseBytes = await readFile(path.join(repoRoot, "datasets", "sql-practice-lab", "practice.sqlite"));
const database = new sql.Database(databaseBytes);
const availableTables = new Set(database.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")[0]?.values.map(([name]) => String(name)) ?? []);
let checkedQueries = 0;

for (const { module, lesson } of allLessons) {
  for (const section of lesson.sections) {
    for (const block of section.blocks) {
      if (block.type !== "sql_example" || !block.query || !block.dataset_version) continue;
      checkedQueries += 1;
      if (block.dataset_version !== course.dataset.version) {
        failures.push(`${module.lesson_id} / ${block.title}: dataset version ${block.dataset_version} does not match course version ${course.dataset.version}.`);
      }
      for (const table of block.tables ?? []) {
        if (!availableTables.has(table)) failures.push(`${module.lesson_id} / ${block.title}: table ${table} is missing from the practice database.`);
      }
      try {
        const actual = runOneStatement(database, block.query);
        if (block.output) {
          const expected = block.output;
          const columnsMatch = actual.columns.length === expected.columns.length && expected.columns.every((column, index) => actual.columns[index] === column);
          const rowsMatch = expected.rows.every((row, rowIndex) => actual.rows[rowIndex]?.length === row.length && row.every((value, cellIndex) => valuesMatch(actual.rows[rowIndex][cellIndex], value)));
          const countMatches = expected.truncated || actual.rows.length === expected.rows.length;
          if (!columnsMatch || !rowsMatch || !countMatches) failures.push(`${module.lesson_id} / ${block.title}: authored output differs from SQLite.`);
        }
      } catch (error) {
        failures.push(`${module.lesson_id} / ${block.title}: ${error instanceof Error ? error.message : "query could not run."}`);
      }
    }
  }
}

database.close();

if (failures.length) {
  console.error(`Learning content validation failed (${failures.length} issue${failures.length === 1 ? "" : "s"}):`);
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exitCode = 1;
} else {
  console.log(`Learning content validated: ${allLessons.length} lessons, ${glossaryIds.size} glossary terms, ${checkedQueries} dataset-backed SQLite examples.`);
}
