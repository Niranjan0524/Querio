"use client";

import { useEffect, useRef, useState } from "react";
import { DatabaseBrowser } from "@/features/database/database-browser";
import { loadDatasetManifest, type DatasetManifest, type ReferenceQuestion } from "@/lib/content";
import type {
  AnswerCheckErrorMessage,
  AnswerCheckResultMessage,
  QueryResultMessage,
  SqlWorkerResponse,
  TablePreviewMessage,
} from "./sql-worker-protocol";

const QUERY_TIMEOUT_MS = 3_000;
const INITIAL_QUERY = `SELECT name, city, credit_score
FROM customers
ORDER BY credit_score DESC
LIMIT 10;`;

type EngineState = "loading" | "ready" | "error" | "restarting";
type QueryOutput =
  | QueryResultMessage
  | { type: "query_error"; requestId: number; message: string; elapsedMs: number }
  | AnswerCheckResultMessage
  | AnswerCheckErrorMessage;

interface SqlPlaygroundProps {
  activeQuestion: ReferenceQuestion | null;
}

function displayCell(value: string | number | null) {
  if (value === null) return "NULL";
  return String(value);
}

export function SqlPlayground({ activeQuestion }: SqlPlaygroundProps) {
  const workerRef = useRef<Worker | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const requestIdRef = useRef(0);
  const activeQueryIdRef = useRef<number | null>(null);
  const activePreviewIdRef = useRef<number | null>(null);
  const previousQuestionIdRef = useRef<string | null>(activeQuestion?.id ?? null);
  const selectedTableRef = useRef<string | null>(null);
  const requestPreviewRef = useRef<(tableName: string) => void>(() => {});
  const [generation, setGeneration] = useState(0);
  const [engineState, setEngineState] = useState<EngineState>("loading");
  const [tableCount, setTableCount] = useState<number | null>(null);
  const [manifest, setManifest] = useState<DatasetManifest | null>(null);
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [tablePreview, setTablePreview] = useState<TablePreviewMessage | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [query, setQuery] = useState(activeQuestion ? "" : INITIAL_QUERY);
  const [hintOpen, setHintOpen] = useState(false);
  const [databaseOpen, setDatabaseOpen] = useState(false);
  const [output, setOutput] = useState<QueryOutput | null>(null);
  const [running, setRunning] = useState(false);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (previousQuestionIdRef.current === activeQuestion?.id) return;
    previousQuestionIdRef.current = activeQuestion?.id ?? null;
    setQuery("");
    setOutput(null);
    setChecking(false);
    setHintOpen(false);

    if (activeQueryIdRef.current !== null) {
      workerRef.current?.terminate();
      workerRef.current = null;
      activeQueryIdRef.current = null;
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      setRunning(false);
      setEngineState("restarting");
      setGeneration((current) => current + 1);
    }
  }, [activeQuestion?.id]);

  useEffect(() => {
    let disposed = false;
    const worker = new Worker(new URL("../../workers/sql.worker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;
    setEngineState("loading");

    const requestTablePreview = (tableName: string) => {
      const requestId = ++requestIdRef.current;
      activePreviewIdRef.current = requestId;
      setTablePreview(null);
      setPreviewError(null);
      setPreviewLoading(true);
      worker.postMessage({ type: "inspect_table", requestId, tableName });
    };
    requestPreviewRef.current = requestTablePreview;

    worker.onmessage = (event: MessageEvent<SqlWorkerResponse>) => {
      const message = event.data;
      if (message.type === "ready") {
        setTableCount(message.tableCount);
        setEngineState("ready");
        if (selectedTableRef.current) requestTablePreview(selectedTableRef.current);
        return;
      }
      if (message.type === "initialization_error") {
        setEngineState("error");
        setPreviewLoading(false);
        setPreviewError(message.message);
        setOutput({ type: "query_error", requestId: 0, message: message.message, elapsedMs: 0 });
        return;
      }
      if (message.type === "table_preview") {
        if (message.requestId !== activePreviewIdRef.current) return;
        setTablePreview(message);
        setPreviewError(null);
        setPreviewLoading(false);
        return;
      }
      if (message.type === "table_error") {
        if (message.requestId !== activePreviewIdRef.current) return;
        setPreviewError(message.message);
        setPreviewLoading(false);
        return;
      }
      if (message.requestId !== activeQueryIdRef.current) return;

      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      setRunning(false);
      setChecking(false);
      activeQueryIdRef.current = null;
      setOutput(message);
    };

    worker.onerror = () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      setRunning(false);
      setEngineState("error");
      setPreviewLoading(false);
      setPreviewError("The SQL worker stopped unexpectedly.");
      setChecking(false);
      activeQueryIdRef.current = null;
      setOutput({ type: "query_error", requestId: 0, message: "The SQL worker stopped unexpectedly.", elapsedMs: 0 });
    };

    void loadDatasetManifest()
      .then((manifest) => {
        if (disposed) return;
        setManifest(manifest);
        const firstTable = manifest.database.table_groups[0]?.tables[0] ?? null;
        selectedTableRef.current = firstTable;
        setSelectedTable(firstTable);
        setPreviewLoading(firstTable !== null);
        worker.postMessage({
          type: "initialize",
          databaseUrl: manifest.database.url,
          wasmUrl: manifest.runtime.wasm_url,
        });
      })
      .catch((error: unknown) => {
        if (disposed) return;
        setEngineState("error");
        setPreviewLoading(false);
        setOutput({
          type: "query_error",
          requestId: 0,
          message: error instanceof Error ? error.message : "Unable to load the practice database.",
          elapsedMs: 0,
        });
      });

    return () => {
      disposed = true;
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
      worker.terminate();
      if (requestPreviewRef.current === requestTablePreview) requestPreviewRef.current = () => {};
      if (workerRef.current === worker) workerRef.current = null;
    };
  }, [generation]);

  function sendQuery(check: boolean) {
    const worker = workerRef.current;
    if (!worker || engineState !== "ready" || running) return;
    if (check && !activeQuestion) return;

    const requestId = ++requestIdRef.current;
    activeQueryIdRef.current = requestId;
    setRunning(true);
    setChecking(check);
    setOutput(null);
    if (check && activeQuestion) {
      worker.postMessage({
        type: "check_answer",
        requestId,
        sql: query,
        referenceSql: activeQuestion.solution_sql,
        evaluation: {
          require_row_order: activeQuestion.evaluation.require_row_order,
          tolerate_order_difference: activeQuestion.evaluation.tolerate_order_difference,
        },
      });
    } else {
      worker.postMessage({ type: "execute", requestId, sql: query });
    }
    timeoutRef.current = window.setTimeout(() => {
      worker.terminate();
      if (workerRef.current === worker) workerRef.current = null;
      activeQueryIdRef.current = null;
      timeoutRef.current = null;
      setRunning(false);
      setChecking(false);
      setEngineState("restarting");
      setOutput({
        type: "query_error",
        requestId,
        message: `Query exceeded the ${QUERY_TIMEOUT_MS / 1000}-second time limit. The worker was restarted.`,
        elapsedMs: QUERY_TIMEOUT_MS,
      });
      setGeneration((current) => current + 1);
    }, QUERY_TIMEOUT_MS);
  }

  function selectTable(tableName: string) {
    selectedTableRef.current = tableName;
    setSelectedTable(tableName);
    setTablePreview(null);
    setPreviewError(null);
    if (engineState === "ready") {
      requestPreviewRef.current(tableName);
    } else {
      setPreviewLoading(true);
    }
  }

  const ready = engineState === "ready";
  const answerCheck = output?.type === "answer_check_result" ? output : null;
  const answerCheckError: AnswerCheckErrorMessage | null = output?.type === "answer_check_error" ? output : null;
  const result = output?.type === "query_result" ? output :
    answerCheck?.candidate ?? answerCheckError?.candidate ?? null;
  const queryError = output?.type === "query_error" ? output : null;
  const questionPrompt = activeQuestion?.prompt_html
    .replace(/<br\s*\/?\s*>/gi, " ").replace(/<[^>]*>/g, " ")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ").trim();

  return (
    <div className={`practice-workspace ${activeQuestion ? `ide-workspace ${databaseOpen ? "database-expanded" : "database-collapsed"}` : "sample-workspace"}`}>
      {activeQuestion && (
        <button className="ide-database-toggle" aria-expanded={databaseOpen} onClick={() => setDatabaseOpen((open) => !open)} type="button">
          <span><strong>Practice database</strong><small>{manifest ? `${manifest.database.table_count} tables · ${manifest.database.row_count.toLocaleString()} rows` : "Loading schema…"}</small></span>
          <span>{databaseOpen ? "Hide tables ↑" : "Show tables ↓"}</span>
        </button>
      )}
      {manifest && (!activeQuestion || databaseOpen) && (
        <div className={activeQuestion ? "ide-database-panel" : ""}>
        <DatabaseBrowser
          groups={manifest.database.table_groups}
          selectedTable={selectedTable}
          preview={tablePreview}
          loading={previewLoading}
          error={previewError}
          onSelectTable={selectTable}
        />
        </div>
      )}
      <div className="playground-card">
      <div className="playground-toolbar">
        <div className="playground-file"><span className="file-dot" aria-hidden="true" /> scratch.sql</div>
        <div className={`engine-indicator ${engineState}`} role="status" aria-live="polite">
          <span className="status-dot" aria-hidden="true" />
          {engineState === "ready" && tableCount !== null ? `SQLite ready · ${tableCount} tables` :
            engineState === "restarting" ? "Restarting worker…" :
              engineState === "error" ? "Engine unavailable" : "Loading browser database…"}
        </div>
      </div>
      <label className="sql-label" htmlFor="sql-query">Your SQL query</label>
      <textarea
        id="sql-query"
        className="sql-editor"
        aria-describedby="sql-helper"
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className="playground-controls">
        <p id="sql-helper">Runs locally in your browser · One statement · Up to 200 rows</p>
        <div className="playground-actions">
          {engineState === "error" && (
            <button className="retry-button" onClick={() => {
              setOutput(null);
              setEngineState("loading");
              setPreviewError(null);
              setPreviewLoading(selectedTableRef.current !== null);
              setGeneration((current) => current + 1);
            }} type="button">
              Retry loading
            </button>
          )}
          {activeQuestion && (
            <button className="check-button" disabled={!ready || running || !query.trim()} onClick={() => sendQuery(true)} type="button">
              {running && checking ? <><span className="spinner" aria-hidden="true" /> Checking</> : "Check answer"}
            </button>
          )}
          <button className="run-button" disabled={!ready || running || !query.trim()} onClick={() => sendQuery(false)} type="button">
            {running && !checking ? <><span className="spinner" aria-hidden="true" /> Running</> : <><span aria-hidden="true">▶</span> Run query</>}
          </button>
        </div>
      </div>

      <div className="result-panel" aria-live="polite">
        <div className="result-heading">
          <span>Results</span>
          {result && <span className="result-meta">{result.rows.length} rows · {result.elapsedMs} ms</span>}
          {queryError && queryError.elapsedMs > 0 && <span className="result-meta">{queryError.elapsedMs} ms</span>}
          {answerCheck && <span className={`answer-check-badge ${answerCheck.correct ? "correct" : "incorrect"}`}>{answerCheck.correct ? "Correct" : "Not quite"}</span>}
        </div>
        {queryError && <p className="query-error">{queryError.message}</p>}
        {answerCheckError && <p className="query-error">{answerCheckError.message}</p>}
        {answerCheck && <p className={`answer-feedback ${answerCheck.correct ? "correct" : "incorrect"}`}>{answerCheck.feedback}</p>}
        {result ? (
          result.columns.length === 0 ? (
            <p className="empty-result">Statement executed successfully. This query did not return rows.</p>
          ) : (
            <div className="result-table-wrap">
              <table className="result-table">
                <thead><tr>{result.columns.map((column, index) => <th key={`${column}-${index}`}>{column}</th>)}</tr></thead>
                <tbody>
                  {result.rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{displayCell(cell)}</td>)}</tr>
                  ))}
                </tbody>
              </table>
              {result.truncated && <p className="result-limit">Output capped to keep the practice page responsive.</p>}
            </div>
          )
        ) : !queryError && !answerCheckError ? (
          <p className="empty-result">Run a query to see your results here.</p>
        ) : null}
      </div>
      </div>
      {activeQuestion && (
        <aside className="ide-question-panel" aria-label="Question details">
          <div className="ide-question-card">
            <span className="detail-label">Your challenge</span>
            <p className="ide-question-prompt">{questionPrompt}</p>
            <button className="hint-toggle ide-hint-toggle" aria-expanded={hintOpen} onClick={() => setHintOpen((open) => !open)} type="button">
              <span aria-hidden="true">✳</span>{hintOpen ? "Hide hint" : "Get a hint"}<span className="hint-chevron">{hintOpen ? "−" : "+"}</span>
            </button>
            {hintOpen && <p className="hint-content">{activeQuestion.hint}</p>}
          </div>
          <div className="ide-side-note"><span className="detail-label">How it works</span><p>Write one SQL statement, run it to inspect your output, then check it against the expected result.</p><span className="ide-local-note"><i /> Runs privately in your browser</span></div>
        </aside>
      )}
    </div>
  );
}
