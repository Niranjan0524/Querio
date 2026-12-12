"use client";

import { memo, useState } from "react";
import dynamic from "next/dynamic";
import { LoadingState } from "@/components/loading-state";
import { DatabaseBrowser } from "@/features/database/database-browser";
import { inputTableDescriptions } from "./input-table-descriptions";
import type { DatasetManifest, ReferenceQuestion, DatasetTableGroup } from "@/lib/content";
import type { DatabaseSchema, InputTablePreview, TablePreviewMessage, QueryResultData, QueryResultMessage, AnswerCheckErrorMessage, AnswerCheckResultMessage } from "./sql-worker-protocol";

const SqlCodeEditor = dynamic(() => import("./sql-code-editor").then((module) => module.SqlCodeEditor), {
  ssr: false,
  loading: () => <div className="sql-editor-loading" role="status">Preparing SQL editor…</div>,
});

export type PracticeEngineState = "loading" | "ready" | "error" | "restarting";
export type PracticeQueryOutput = QueryResultMessage
  | { type: "query_error"; requestId: number; message: string; elapsedMs: number }
  | AnswerCheckResultMessage
  | AnswerCheckErrorMessage;
export interface ExpectedOutputState { status: "idle" | "loading" | "ready" | "error"; result?: QueryResultData; message?: string }

function displayCell(value: string | number | null) {
  return value === null ? "NULL" : String(value);
}

interface DatabasePanelProps {
  activeQuestion: ReferenceQuestion | null;
  manifest: DatasetManifest | null;
  groups: DatasetTableGroup[];
  databaseOpen: boolean;
  selectedTable: string | null;
  preview: TablePreviewMessage | null;
  loading: boolean;
  error: string | null;
  onToggle: () => void;
  onSelectTable: (tableName: string) => void;
  schemaDetails: DatabaseSchema;
  tableRowCounts: Record<string, number>;
  onUseTable?: (tableName: string) => void;
  onTrySampleQuery?: (tableName: string) => void;
  showBrowser?: boolean;
}

export const DatabasePanel = memo(function DatabasePanel({ activeQuestion, manifest, groups, databaseOpen, selectedTable, preview, loading, error, onToggle, onSelectTable, schemaDetails, tableRowCounts, onUseTable, onTrySampleQuery, showBrowser = true }: DatabasePanelProps) {
  const relatedTableCount = groups.reduce((sum, group) => sum + group.tables.length, 0);
  return <>
    {activeQuestion && <button className="ide-database-toggle" aria-expanded={databaseOpen} onClick={onToggle} type="button">
      <span><strong>Practice database</strong><small>{manifest ? `${relatedTableCount} related ${relatedTableCount === 1 ? "table" : "tables"} · ${manifest.database.row_count.toLocaleString()} dataset rows` : "Loading schema…"}</small></span>
      <span>{databaseOpen ? "Hide tables ↑" : "Show tables ↓"}</span>
    </button>}
    {showBrowser && manifest && (!activeQuestion || databaseOpen) && <div className={activeQuestion ? "ide-database-panel" : ""}>
      <DatabaseBrowser groups={groups} selectedTable={selectedTable} preview={preview} loading={loading} error={error} onSelectTable={onSelectTable} schemaDetails={schemaDetails} tableRowCounts={tableRowCounts} onUseTable={onUseTable} onTrySampleQuery={onTrySampleQuery} />
    </div>}
    {showBrowser && !manifest && <div className={`database-loading-panel${activeQuestion ? " ide-database-panel" : ""}`} role="status"><span className="atlas-loading"><i /> Building your schema map…</span></div>}
  </>;
});

interface PlaygroundCardProps {
  activeQuestion: ReferenceQuestion | null;
  engineState: PracticeEngineState;
  tableCount: number | null;
  schema: Record<string, string[]>;
  insertRequest: { id: number; text: string } | null;
  query: string;
  output: PracticeQueryOutput | null;
  expectedOutput: ExpectedOutputState;
  running: boolean;
  checking: boolean;
  ready: boolean;
  onQueryChange: (value: string) => void;
  onRun: () => void;
  onCheck: () => void;
  onRetry: () => void;
}

export const PlaygroundCard = memo(function PlaygroundCard({ activeQuestion, engineState, tableCount, schema, insertRequest, query, output, expectedOutput, running, checking, ready, onQueryChange, onRun, onCheck, onRetry }: PlaygroundCardProps) {
  const [wrapLines, setWrapLines] = useState(false);
  const answerCheck = output?.type === "answer_check_result" ? output : null;
  const answerCheckError = output?.type === "answer_check_error" ? output : null;
  const result = output?.type === "query_result" ? output : answerCheck?.candidate ?? answerCheckError?.candidate ?? null;
  const queryError = output?.type === "query_error" ? output : null;

  return <div className="playground-card">
    <div className="playground-toolbar">
      <div className="playground-file"><span className="file-dot" aria-hidden="true" /> scratch.sql</div>
      <div className={`engine-indicator ${engineState}`} role="status" aria-live="polite"><span className="status-dot" aria-hidden="true" />
        {engineState === "ready" && tableCount !== null ? `SQLite ready · ${tableCount} tables` : engineState === "restarting" ? "Restarting worker…" : engineState === "error" ? "Engine unavailable" : "Loading browser database…"}
      </div>
    </div>
    <div className="sql-editor-label-row">
      <div className="sql-label" id="sql-query-label">Your SQL query</div>
      <button
        aria-label={wrapLines ? "Disable line wrapping" : "Wrap long SQL lines"}
        aria-pressed={wrapLines}
        className={`sql-wrap-toggle${wrapLines ? " is-active" : ""}`}
        onClick={() => setWrapLines((value) => !value)}
        title={wrapLines ? "Turn off line wrapping" : "Wrap long SQL lines to the editor width"}
        type="button"
      >
        <svg aria-hidden="true" fill="none" viewBox="0 0 24 24"><path d="M4 6h16M4 10h11a3 3 0 0 1 0 6h-2m0 0 2-2m-2 2 2 2M4 20h9" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" /></svg>
        <span>Wrap lines</span>
      </button>
    </div>
    <SqlCodeEditor value={query} schema={schema} wrapLines={wrapLines} onChange={onQueryChange} insertRequest={insertRequest} />
    <div className="playground-controls">
      <p id="sql-helper">Runs locally in your browser · One statement · Up to 200 rows</p>
      <div className="playground-actions">
        {engineState === "error" && <button className="retry-button" onClick={onRetry} type="button">Retry loading</button>}
        <button className="run-button" disabled={!ready || running || !query.trim()} onClick={onRun} type="button">{running && !checking ? <><span className="spinner" aria-hidden="true" /> Running</> : <><span aria-hidden="true">▶</span> Run</>}</button>
        {activeQuestion && <button className="check-button" disabled={!ready || running || !query.trim()} onClick={onCheck} type="button">{running && checking ? <><span className="spinner" aria-hidden="true" /> Checking</> : "Submit"}</button>}
      </div>
    </div>
    <div className="result-panel" aria-live="polite">
      <div className="result-heading">
        <div className="result-heading-main"><span>Results</span>
          {result && <span className="result-meta">{result.rows.length} {result.rows.length === 1 ? "row" : "rows"}<i aria-hidden="true">·</i>{result.elapsedMs} ms</span>}
          {!result && queryError && queryError.elapsedMs > 0 && <span className="result-meta">{queryError.elapsedMs} ms</span>}
        </div>
      </div>
      {queryError && <p className="query-error">{queryError.message}</p>}
      {answerCheckError && <p className="query-error">{answerCheckError.message}</p>}
      {answerCheck && <div className={`answer-verdict ${answerCheck.correct ? "correct" : "incorrect"}`} role="status" aria-live="polite">
        <span className="answer-verdict-icon" aria-hidden="true">{answerCheck.correct ? "✓" : "↻"}</span>
        <div className="answer-verdict-copy"><strong>{answerCheck.correct ? "That’s correct!" : "Not quite yet"}</strong><p>{answerCheck.correct ? "Your output matches the expected answer." : answerCheck.feedback}</p></div>
        <span className="answer-verdict-mark" aria-hidden="true">{answerCheck.correct ? "PASSED" : "RETRY"}</span>
      </div>}
      {answerCheck && !answerCheck.correct ? <div className="answer-comparison" aria-label="Compare your result with the expected result">
        <ComparisonResult title="Your result" result={answerCheck.candidate} />
        <ComparisonResult title="Expected result" result={expectedOutput.status === "ready" ? expectedOutput.result ?? null : null} pending={expectedOutput.status === "loading"} />
      </div> : result ? result.columns.length === 0 ? <p className="empty-result">Statement executed successfully. This query did not return rows.</p> : <div className="result-table-wrap"><table className="result-table"><thead><tr>{result.columns.map((column, index) => <th key={`${column}-${index}`}>{column}</th>)}</tr></thead><tbody>{result.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{displayCell(cell)}</td>)}</tr>)}</tbody></table>{result.truncated && <p className="result-limit">Output capped to keep the practice page responsive.</p>}</div> : !queryError && !answerCheckError ? <p className="empty-result">Run a query to see your results here.</p> : null}
    </div>
  </div>;
});

function ComparisonResult({ title, result, pending = false }: { title: string; result: QueryResultData | null; pending?: boolean }) {
  return <section className="answer-comparison-card" aria-label={title}>
    <header><h3>{title}</h3>{result && <span>{result.rows.length}{result.truncated ? "+" : ""} {result.rows.length === 1 ? "row" : "rows"}</span>}</header>
    {pending ? <p className="answer-comparison-empty">Loading expected result…</p> : !result ? <p className="answer-comparison-empty">Expected result is unavailable.</p> : result.columns.length === 0 ? <p className="answer-comparison-empty">This query returned no columns.</p> : <div className="answer-comparison-table-wrap"><table className="result-table"><thead><tr>{result.columns.map((column, index) => <th key={`${column}-${index}`}>{column}</th>)}</tr></thead><tbody>{result.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{displayCell(cell)}</td>)}</tr>)}</tbody></table>{result.rows.length === 0 && <p className="answer-comparison-empty">No rows returned.</p>}{result.truncated && <p className="result-limit">Output capped at 200 rows.</p>}</div>}
  </section>;
}

interface QuestionPanelProps {
  question: ReferenceQuestion;
  expected: ExpectedOutputState;
  showHint?: boolean;
  tablePreviews?: Record<string, InputTablePreview>;
  previewsLoading?: boolean;
}

function renderDescription(text: string) {
  return text.split(/\n{2,}/).filter(Boolean).map((paragraph, paragraphIndex) => <p key={paragraphIndex}>
    {paragraph.split(/(`[^`]+`)/g).map((part, partIndex) => part.startsWith("`") && part.endsWith("`")
      ? <code key={partIndex}>{part.slice(1, -1)}</code>
      : part)}
  </p>);
}

export const QuestionPanel = memo(function QuestionPanel({ question, expected, showHint = true, tablePreviews = {}, previewsLoading = false }: QuestionPanelProps) {
  const [hintOpen, setHintOpen] = useState(false);
  return <aside className="ide-question-panel" aria-label="Question details">
    <div className="ide-question-card"><div className="ide-question-label-row"><span className="detail-label">Problem description</span>{question.company && <span className="company-context-badge">{question.company.name} · interview pattern</span>}</div><div className="ide-question-prompt">{renderDescription(question.description)}</div>
      {question.notes.length > 0 && <section className="question-notes" aria-label="Notes"><h3>Notes</h3><ul>{question.notes.map((note, index) => <li key={index}>{note}</li>)}</ul></section>}
      {question.tables.length > 0 && <section className="question-input-tables" aria-label="Input tables"><div className="question-input-heading"><div><span className="detail-label">Your data</span><h2>Input tables</h2></div><span className="question-input-preview-label">3-row previews</span></div>
        <div className="question-input-table-list">{question.tables.map((table) => {
          const preview = tablePreviews[table];
          return <article className="question-input-table" key={table}>
            <header className="question-input-table-heading"><div><code>{table}</code><p>{inputTableDescriptions[table] ?? "Rows from this input table in the practice database."}</p></div><span>{preview ? `${preview.sampleRows.length}${preview.truncated ? "+" : ""} ${preview.sampleRows.length === 1 ? "row" : "rows"}` : "Sample data"}</span></header>
            {preview?.error ? <p className="question-input-state question-input-error">Sample rows are unavailable right now. You can still use this table in your query.</p>
              : preview ? preview.sampleRows.length > 0 ? <div className="question-input-table-scroll" role="region" aria-label={`${table} sample rows`} tabIndex={0}><table className="question-input-table-data"><thead><tr>{preview.sampleColumns.map((column, index) => <th key={`${column}-${index}`}>{column}</th>)}</tr></thead><tbody>{preview.sampleRows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((value, columnIndex) => <td key={columnIndex}>{displayCell(value)}</td>)}</tr>)}</tbody></table></div>
                : <p className="question-input-state">This table has no sample rows.</p>
              : previewsLoading ? <div className="question-input-loading" role="status"><span />Loading sample rows…</div>
                : <p className="question-input-state">Sample rows will appear when the database is ready.</p>}
          </article>;
        })}</div>
        <p className="question-input-footnote"><span aria-hidden="true">ⓘ</span> These rows are a preview. Your query runs against the full table.</p>
      </section>}
      {showHint && <>
        <button className="hint-toggle ide-hint-toggle" aria-expanded={hintOpen} onClick={() => setHintOpen((open) => !open)} type="button"><span aria-hidden="true">✳</span>{hintOpen ? "Hide hint" : "Get a hint"}<span className="hint-chevron">{hintOpen ? "−" : "+"}</span></button>
        {hintOpen && <p className="hint-content">{question.hint}</p>}
      </>}
    </div>
    <section className="expected-output-card" aria-labelledby="expected-output-title" aria-live="polite">
      <div className="expected-output-heading"><h2 id="expected-output-title">Expected output</h2>{expected.status === "ready" && expected.result && <span>{expected.result.rows.length}{expected.result.truncated ? "+" : ""} rows</span>}</div>
      {expected.status === "loading" && <LoadingState title="Preparing expected output" />}
      {expected.status === "error" && <p className="expected-output-message expected-output-error">{expected.message}</p>}
      {expected.status === "ready" && expected.result && (expected.result.columns.length === 0 ? <p className="expected-output-message">The reference query returned no columns.</p> : <div className="expected-output-table-wrap"><table className="result-table expected-output-table"><thead><tr>{expected.result.columns.map((column, index) => <th key={`${column}-${index}`}>{column}</th>)}</tr></thead><tbody>{expected.result.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{displayCell(cell)}</td>)}</tr>)}</tbody></table>{expected.result.rows.length === 0 && <p className="expected-output-message">This reference answer is an empty result set for the current dataset.</p>}{expected.result.truncated && <p className="result-limit">Expected output is capped at 200 rows.</p>}</div>)}
    </section>
  </aside>;
});
