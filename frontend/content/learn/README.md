# SQL course content

The SQL course is authored as JSON and rendered by the Learn pages. Keep lesson text, examples, and navigation data here; keep presentation and interaction code in `src/app/learn` and `src/components`.

## Files

- `course.json` is the ordered curriculum and stable lesson route map. Each ready module needs a unique `lesson_id`, a short description, an estimated time, and prerequisites that use other module IDs.
- `lessons/<lesson_id>.json` contains the lesson summary, goals, sections, and content blocks.
- `glossary.json` contains stable glossary term IDs, definitions, and related terms. Lesson links use `/learn/glossary/<term-id>`.
- `practice-links.json` maps lesson IDs to exact topic names from the SQL question bank. Leave lessons without a directly relevant practice collection unmapped.

Lesson and section IDs become URLs and page anchors. Treat them as stable once published. To rename a lesson title, update the course module and lesson title together; do not rename its ID just to change its display text.

## Lesson structure

Each lesson uses `schema_version: 1` and contains:

```json
{
  "schema_version": 1,
  "id": "filtering-rows",
  "module_id": "filtering-rows",
  "order": 3,
  "title": "Filtering rows",
  "summary": "A one-sentence lesson summary.",
  "prerequisites": ["your-first-queries"],
  "learning_goals": ["Describe what a WHERE clause filters."],
  "sections": [
    {
      "id": "comparison-filters",
      "title": "Comparison filters",
      "blocks": []
    }
  ]
}
```

Supported blocks:

- `markdown`: lesson explanation. Inline code uses backticks, emphasis uses `**bold**`, and glossary links use `[term](/learn/glossary/term-id)`.
- `callout`: short note or tip with `tone`, `title`, and `content`.
- `sql_example`: a query with an explanation and optional authored `output`. For an example that uses the practice database, include `dialect: "SQLite"`, `dataset_version` matching `course.json`, and the exact table names in `tables`. These examples get a Run in SQLite action.
- `sql_reference`: a display-only SQL statement with `statement` and `effect`. Use it for writes, schema changes, transaction control, or diagnostics that should not run against the practice dataset.
- `exercise`: a prompt with optional hints.
- `syntax`: the general form of a SQL pattern. Show it before the worked example, and add a separate syntax block before each example when a section teaches multiple forms.

For dataset-backed examples, keep authored output columns and rows in sync with the query. Use deterministic ordering and a reasonable `LIMIT` where the lesson is teaching a preview. The browser SQL worker caps execution results; the lesson view displays at most 20 rows.

Glossary IDs referenced in lesson text must exist in `glossary.json`. `practice-links.json` maps lesson IDs to exact practice topic names from the question bank. Update it when the practice taxonomy changes; do not link a lesson to a merely similar topic.

Keep each section focused on one concept. Use a short plain-language introduction, then a syntax block, then its example and output. Put common mistakes or portability notes in a concise callout. Use `preview_topics` in `course.json` for concrete subtopics shown when a learner hovers or focuses a course-index title.

## Validate changes

From `frontend/`, run:

```powershell
npm run validate:learning
npm run typecheck
npm run build
```

The learning validator checks course and lesson IDs, section anchors, glossary links, syntax-before-example ordering, dataset versions and tables, and runs dataset-backed examples against the canonical `datasets/sql-practice-lab/practice.sqlite` database using the installed sql.js engine. The build prepares the public dataset assets and verifies the statically generated Learn and glossary routes.
