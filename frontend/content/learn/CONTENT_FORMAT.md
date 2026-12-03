# Learning content format

Querio's learning course is authored as JSON content in this directory. JSON keeps lessons easy to validate and review without adding a content framework or mixing presentation markup into course material. The Learn UI will render these records as reusable lesson blocks.

## Files

- `lesson.schema.json` defines the version 1 lesson shape.
- `course.json` defines course metadata and ordered module references.
- `glossary.json` defines stable glossary entries.
- `lessons/<lesson-id>.json` contains one lesson per file.

`course.json` uses `schema_version`, `id`, `title`, `description`, `dialect`, a dataset `{ id, version }`, and an ordered `modules` array. Each module has `id`, `title`, `order`, `description`, `lesson_id`, `estimated_minutes`, `status` (`ready` or `planned`), and `prerequisites` (earlier lesson IDs). A planned module is listed in the curriculum but must not be presented as an available lesson until its lesson file exists.

`glossary.json` uses `schema_version` and a `terms` array. Each term has a stable `id`, display `term`, concise `definition`, and `related_terms` (other stable term IDs). Lesson links use the same IDs.

## Lesson structure

Each lesson has a stable `id`, `module_id`, `order`, title, summary, prerequisites, learning goals, and ordered sections. Sections have stable anchor IDs and ordered blocks. Do not encode layout, colors, or responsive behavior in content files.

Supported version 1 blocks:

- `markdown`: prose using a conservative Markdown subset (paragraphs, emphasis, lists, inline code, and links).
- `callout`: a short note, tip, or warning with a plain text body.
- `sql_example`: a SQLite query, table references, explanation, and an exact output snapshot.
- `sql_reference`: a display-only SQL statement for DDL, DML, transaction control, or engine-specific diagnostics. Its context identifies illustrative tables or a reference to the bundled schema; it must not be run against the course dataset.
- `exercise`: a practice prompt with optional progressive hints; do not embed the solution in the prompt.
- `syntax`: the general form of a SQL pattern, shown before its worked example.

## Teaching order and readability

Build each lesson as short sections, one idea at a time. Start with a plain-language explanation, show a `syntax` block for the new SQL pattern, then show a worked `sql_example` or `sql_reference` that uses it. When a section teaches two distinct forms, give each form its own syntax block immediately before its example. Explain unfamiliar terms in context and link to the glossary when it offers a fuller definition. Keep paragraphs focused; use callouts for a specific tip or common mistake, and finish with an exercise when learners can apply the idea.

The course index's `preview_topics` are the short SQL attributes learners see when they hover or focus a lesson title. List the concrete concepts taught there (for example `LEFT JOIN`, `RIGHT JOIN`, and `CROSS JOIN`), rather than repeating the lesson title.

Glossary links use the stable route form `/learn/glossary/<term-id>`, for example `[primary key](/learn/glossary/primary-key)`. Link targets must exist in `glossary.json`. SQL is stored as plain text in `query` or `statement`; rendering and syntax highlighting belong to the UI.

## SQL example outputs

An SQL example records the exact result shown to the learner as `output.columns` and `output.rows`. The output must be produced by running the query against the named dataset version, not typed from memory. Keep examples small (normally no more than 10 output rows); if rows are omitted, set `output.truncated` to `true`. Output column order and row order must match the query result. Use a deterministic `ORDER BY` whenever row order is meaningful.

For a conceptual illustration that does not use the practice database, use a SQL example with `dataset_version: "illustrative"` and include the minimal input table in its explanation. Never label illustrative rows as real dataset output.

## Authoring and validation rules

1. Keep the course dialect explicitly SQLite and use syntax supported by the bundled browser engine.
2. Use exact schema table and column names. The practice database is the versioned SQL Practice Lab SQLite asset; it is separate from Querio's MySQL application database.
3. Verify every query and output against the named dataset version. A lesson change must not silently change an expected result.
4. Use `sql_reference` for mutating, schema-changing, transaction-control, or engine-specific diagnostic examples. These snippets are display-only and must never be executed against the bundled practice database.
5. Give every lesson, section, module, and glossary entry a stable lowercase kebab-case ID. Avoid reusing IDs after removal.
6. For each new SQL concept, show its syntax before the worked example. Explain behavior and the reason for a clause, not just its spelling.
7. Use glossary links for concepts that receive a fuller definition elsewhere; keep the link text meaningful when read aloud.
8. Add a prerequisite only when a learner needs that earlier lesson to understand the new one.
9. Keep editorial content independent of React, CSS classes, component names, and route implementation details.

The lesson JSON must conform to `lesson.schema.json`. Content validation should additionally check course references, unique IDs, glossary links, syntax-before-example ordering, SQL execution, and equality between stored output snapshots and SQLite results.
