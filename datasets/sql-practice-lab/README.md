# SQL Practice Lab sample dataset

This SQLite database was extracted from the sample data embedded in `index.html` in the source repository below. It contains the source site's two practice table groups in one database: a banking/finance group and an employee/orders group.

- **Source:** [ebiisharifi/sql-practice-lab](https://github.com/ebiisharifi/sql-practice-lab)
- **Source revision:** `304c63a372bba32cf10de63c43771263443a3773` (2026-07-19)
- **Source license:** MIT; the original license is included in [`LICENSE`](LICENSE).
- **Artifact:** [`practice.sqlite`](practice.sqlite)
- **Reference questions:** [`reference-questions.json`](reference-questions.json), 188 questions (156 imported and 32 authored)
- **Additional questions:** 51 interview-pattern questions and 60 original medium/hard questions
- **Total questions in Querio:** 299 (188 reference, 51 interview-pattern, 60 curated)
- **Contents:** 15 tables, 1,147 rows total.
- **SHA-256:** `160a05da4cd3c40980c3f32cd3f21ec31e8846892aedb8518cbaa199c82d1ea1`
- **Format:** SQLite database file; no SQL server is required to open or query it.

The source dataset contained 397 rows. This project added 50 fictional, realistic-looking rows to every table (750 supplemental rows) to provide more practice data. The added records use unique IDs and consistent references between related customers, accounts, transactions, products, orders, employees, and history rows. These supplemental rows are synthetic sample data, not records about real people or transactions.

The companion reference JSON contains 156 questions imported from the source project, preserving their order and recording the source revision and license, plus 32 original interview-style questions authored for this project. The app also loads its 51-question interview-pattern bank and a separate curated bank of 60 original questions: 30 medium and 30 hard exercises across 15 SQL skill topics. Their SQLite solutions are executed against the bundled schema during dataset preparation. The imported source questions do not provide difficulty labels, so difficulty is not inferred for them. The topic previously labeled “Reported real-interview questions” is now called “Interview scenarios” because that group also includes original exercises that are not claimed to be historically reported.

The curated bank lives in [`../curated-sql-questions.json`](../curated-sql-questions.json), separate from the upstream reference data so source provenance and authored difficulty labels remain clear.

The source is one SQLite database with two logical table groups rather than two separately deployable databases. Review which group(s) to use for the first product dataset before writing the question bank.

The extracted database passed SQLite's `PRAGMA integrity_check` (`ok`). Row counts by table:

| Table | Rows |
| --- | ---: |
| `accounts` | 65 |
| `applications` | 57 |
| `bookings` | 56 |
| `clicks` | 66 |
| `customers` | 62 |
| `departments` | 55 |
| `employees` | 75 |
| `employees_archive` | 75 |
| `logins` | 64 |
| `order_items` | 109 |
| `orders` | 89 |
| `payments` | 84 |
| `products` | 60 |
| `salary_history` | 58 |
| `transactions` | 172 |
