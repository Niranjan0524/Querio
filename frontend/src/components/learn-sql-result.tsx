"use client";

import { useState } from "react";
import { runLessonQuery } from "@/lib/lesson-sql-runner";

interface ResultData {
  columns: string[];
  rows: (string | number | boolean | null)[][];
  truncated: boolean;
  elapsedMs?: number;
}

interface LearnSqlResultProps {
  query: string;
  runnable: boolean;
  initialResult?: ResultData;
}

function ResultTable({ result }: { result: ResultData }) {
  const displayedRows = result.rows.slice(0, 20);
  const limited = result.truncated || result.rows.length > displayedRows.length;
  if (result.columns.length === 0) return <p className="learn-output-empty">The statement ran successfully and did not return rows.</p>;
  return <div className="learn-output-wrap"><table className="learn-output"><thead><tr>{result.columns.map((column, index) => <th key={`${column}-${index}`}>{column}</th>)}</tr></thead><tbody>{displayedRows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((value, cellIndex) => <td key={cellIndex}>{value === null ? <span className="learn-null">NULL</span> : String(value)}</td>)}</tr>)}</tbody></table>{limited && <p className="learn-output-note">Preview limited to the first 20 rows.</p>}</div>;
}

export function LearnSqlResult({ query, runnable, initialResult }: LearnSqlResultProps) {
  const [result, setResult] = useState<ResultData | null>(initialResult ?? null);
  const [isLive, setIsLive] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setRunning(true);
    setError(null);
    try {
      setResult(await runLessonQuery(query));
      setIsLive(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The example could not be run.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="learn-sql-result">
      <div className="learn-result-toolbar">
        <span>{isLive ? "LIVE SQLITE RESULT" : result ? "EXAMPLE OUTPUT" : "RESULT PREVIEW"}</span>
        <div>{isLive && result?.elapsedMs !== undefined && <span className="learn-query-time">{result.elapsedMs} ms</span>}{runnable && <button className="learn-run-button" disabled={running} onClick={run} type="button">{running ? <><i aria-hidden="true" />Preparing…</> : <><svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="m7 4.5 8 5.5-8 5.5v-11Z" fill="currentColor" /></svg>{isLive ? "Run again" : "Run in SQLite"}</>}</button>}</div>
      </div>
      {error && <p className="learn-query-error" role="alert">{error}</p>}
      {result && <ResultTable result={result} />}
    </div>
  );
}
