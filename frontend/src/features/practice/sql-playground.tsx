"use client";

import { useEffect, useRef, useState } from "react";
import { loadDatasetManifest } from "@/lib/content";
import type { QueryResultMessage, SqlWorkerResponse } from "./sql-worker-protocol";

const QUERY_TIMEOUT_MS = 3_000;
const INITIAL_QUERY = `SELECT name, city, credit_score
FROM customers
ORDER BY credit_score DESC
LIMIT 10;`;

type EngineState = "loading" | "ready" | "error" | "restarting";
type QueryOutput = QueryResultMessage | { type: "query_error"; message: string; elapsedMs: number };

function displayCell(value: string | number | null) {
  if (value === null) return "NULL";
  return String(value);
}

export function SqlPlayground() {
  const workerRef = useRef<Worker | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const requestIdRef = useRef(0);
  const [generation, setGeneration] = useState(0);
  const [engineState, setEngineState] = useState<EngineState>("loading");
  const [tableCount, setTableCount] = useState<number | null>(null);
  const [query, setQuery] = useState(INITIAL_QUERY);
  const [output, setOutput] = useState<QueryOutput | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    let disposed = false;
    const worker = new Worker(new URL("../../workers/sql.worker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;
    setEngineState("loading");

    worker.onmessage = (event: MessageEvent<SqlWorkerResponse>) => {
      const message = event.data;
      if (message.type === "ready") {
        setTableCount(message.tableCount);
        setEngineState("ready");
        return;
      }
      if (message.type === "initialization_error") {
        setEngineState("error");
        setOutput({ type: "query_error", message: message.message, elapsedMs: 0 });
        return;
      }

      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      setRunning(false);
      setOutput(message);
    };

    worker.onerror = () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      setRunning(false);
      setEngineState("error");
      setOutput({ type: "query_error", message: "The SQL worker stopped unexpectedly.", elapsedMs: 0 });
    };

    void loadDatasetManifest()
      .then((manifest) => {
        if (disposed) return;
        worker.postMessage({
          type: "initialize",
          databaseUrl: manifest.database.url,
          wasmUrl: manifest.runtime.wasm_url,
        });
      })
      .catch((error: unknown) => {
        if (disposed) return;
        setEngineState("error");
        setOutput({
          type: "query_error",
          message: error instanceof Error ? error.message : "Unable to load the practice database.",
          elapsedMs: 0,
        });
      });

    return () => {
      disposed = true;
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
      worker.terminate();
      if (workerRef.current === worker) workerRef.current = null;
    };
  }, [generation]);

  function runQuery() {
    const worker = workerRef.current;
    if (!worker || engineState !== "ready" || running) return;

    const requestId = ++requestIdRef.current;
    setRunning(true);
    setOutput(null);
    worker.postMessage({ type: "execute", requestId, sql: query });
    timeoutRef.current = window.setTimeout(() => {
      worker.terminate();
      if (workerRef.current === worker) workerRef.current = null;
      timeoutRef.current = null;
      setRunning(false);
      setEngineState("restarting");
      setOutput({
        type: "query_error",
        message: `Query exceeded the ${QUERY_TIMEOUT_MS / 1000}-second time limit. The worker was restarted.`,
        elapsedMs: QUERY_TIMEOUT_MS,
      });
      setGeneration((current) => current + 1);
    }, QUERY_TIMEOUT_MS);
  }

  const ready = engineState === "ready";
  const result = output?.type === "query_result" ? output : null;
  const queryError = output?.type === "query_error" ? output : null;

  return (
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
              setGeneration((current) => current + 1);
            }} type="button">
              Retry loading
            </button>
          )}
          <button className="run-button" disabled={!ready || running || !query.trim()} onClick={runQuery} type="button">
            {running ? <><span className="spinner" aria-hidden="true" /> Running</> : <><span aria-hidden="true">▶</span> Run query</>}
          </button>
        </div>
      </div>

      <div className="result-panel" aria-live="polite">
        <div className="result-heading">
          <span>Results</span>
          {result && <span className="result-meta">{result.rows.length} rows · {result.elapsedMs} ms</span>}
          {queryError && queryError.elapsedMs > 0 && <span className="result-meta">{queryError.elapsedMs} ms</span>}
        </div>
        {queryError ? (
          <p className="query-error">{queryError.message}</p>
        ) : result ? (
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
        ) : (
          <p className="empty-result">Run a query to see your results here.</p>
        )}
      </div>
    </div>
  );
}
