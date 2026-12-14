"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SqlCodeEditor } from "@/features/practice/sql-code-editor";
import { MobileNavigation } from "@/components/mobile-navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { AccountActions } from "@/features/account/account-actions";

type Result = { columns: string[]; rows: Array<Array<string | number | null>> };
type Preview = { table: string; columns: Array<{ name: string; type: string }>; headers: string[]; rows: Array<Array<string | number | null>> };
const SAMPLE = `-- Explore the sample database, or create your own tables.\nSELECT customer_id, first_name, last_name, country\nFROM customers\nORDER BY customer_id\nLIMIT 10;`;

export function SqlCompiler() {
  const workerRef = useRef<Worker | null>(null);
  const selectedTableRef = useRef<string | null>(null);
  const nextId = useRef(0);
  const [query, setQuery] = useState(SAMPLE);
  const [schema, setSchema] = useState<Record<string, string[]>>({});
  const [preview, setPreview] = useState<Preview | null>(null);
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [expandedTable, setExpandedTable] = useState<string | null>(null);
  const [split, setSplit] = useState([21, 50, 29]);
  const [editorHeight, setEditorHeight] = useState(52);
  const [results, setResults] = useState<Result[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState(0);
  const [insert, setInsert] = useState<{ id: number; text: string } | null>(null);
  const [notice, setNotice] = useState("Loading sample database…");

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("querio:sql-compiler-layout:v1") ?? "null") as { split?: number[]; editorHeight?: number } | null;
      if (saved?.split?.length === 3 && saved.split.every((value) => Number.isFinite(value) && value >= 12) && Math.abs(saved.split.reduce((sum, value) => sum + value, 0) - 100) < 1) setSplit(saved.split);
      if (saved?.editorHeight && saved.editorHeight >= 28 && saved.editorHeight <= 78) setEditorHeight(saved.editorHeight);
    } catch { /* Workspace sizing is an optional preference. */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem("querio:sql-compiler-layout:v1", JSON.stringify({ split, editorHeight })); } catch { /* Workspace sizing is an optional preference. */ }
  }, [split, editorHeight]);

  useEffect(() => {
    const worker = new Worker(new URL("../../workers/compiler.worker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;
    worker.onmessage = ({ data }) => {
      if (data.type === "ready") { setSchema(data.schema); setBusy(false); setNotice("Sample database ready · SQLite"); const selected = selectedTableRef.current; if (selected && data.schema[selected]) worker.postMessage({ type: "preview", id: ++nextId.current, table: selected }); }
      if (data.type === "init_error") { setBusy(false); setError(data.message); setNotice("Database unavailable"); }
      if (data.type === "error") { setBusy(false); setError(data.message); }
      if (data.type === "result") { setBusy(false); setResults(data.results); setElapsed(data.elapsedMs); setSchema(data.schema); setError(""); setActiveTab(Math.max(0, data.results.length - 1)); setNotice(data.truncated ? "Results limited to 500 rows per statement" : `${data.results.length} statement${data.results.length === 1 ? "" : "s"} completed`); const selected = selectedTableRef.current; if (selected && data.schema[selected]) worker.postMessage({ type: "preview", id: ++nextId.current, table: selected }); else if (selected) { selectedTableRef.current = null; setSelectedTable(null); setPreview(null); } }
      if (data.type === "preview") { setPreview(data); }
    };
    worker.postMessage({ type: "init", databaseUrl: "/datasets/sql-practice-lab/v1/practice.sqlite", wasmUrl: "/wasm/sql.js/1.16.0/sql-wasm.wasm" });
    return () => { worker.terminate(); workerRef.current = null; };
  }, []);

  const runQuery = useCallback(() => {
    if (busy || !query.trim()) return;
    setBusy(true); setError("");
    workerRef.current?.postMessage({ type: "run", id: ++nextId.current, sql: query });
  }, [busy, query]);
  const inspect = (table: string) => {
    selectedTableRef.current = table;
    setSelectedTable(table);
    setExpandedTable((current) => current === table ? null : table);
    setPreview(null);
    workerRef.current?.postMessage({ type: "preview", id: ++nextId.current, table });
  };
  const insertTable = (table: string) => { setInsert({ id: ++nextId.current, text: `"${table}"` }); };
  const reset = () => { setBusy(true); setResults([]); setError(""); setPreview(null); setNotice("Reloading sample database…"); workerRef.current?.postMessage({ type: "reset" }); };

  const resizeColumns = (index: number, delta: number) => setSplit((current) => {
    const next = [...current];
    const step = Math.max(-next[index] + 12, Math.min(next[index + 1] - 12, delta));
    next[index] += step; next[index + 1] -= step;
    return next;
  });
  const resizeEditor = (delta: number) => setEditorHeight((height) => Math.max(28, Math.min(78, height + delta)));

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") { event.preventDefault(); runQuery(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [runQuery]);

  return <main className="compiler-page">
    <nav className="topbar" aria-label="Main navigation"><a className="brand" href="/" aria-label="Querio home"><span className="brand-mark">q</span><span>querio</span></a><div className="topbar-actions"><a className="nav-note" href="/learn">Learn SQL</a><a className="nav-note" href="/practice">Practice</a><AccountActions /><ThemeToggle /></div><MobileNavigation /></nav>
    <header className="compiler-heading"><div><p className="eyebrow">FREE BROWSER SQL WORKSPACE</p><h1>Online SQL compiler</h1><p>Write SQL, explore real sample tables, and run queries instantly. Everything runs in your browser—no account or database setup needed.</p></div><span className="compiler-dialect">SQLite 3</span></header>
    <section className="compiler-workspace" aria-label="Resizable SQL compiler workspace" style={{ gridTemplateColumns: `${split[0]}fr 8px ${split[1]}fr 8px ${split[2]}fr` }}>
      <aside className="compiler-schema" aria-label="Database tables"><div className="compiler-panel-title"><span>Database</span><span className="compiler-count">{Object.keys(schema).length} tables</span></div><p className="compiler-db-label">querio_sample</p>{Object.entries(schema).map(([table, columns]) => <div className={`compiler-table-node${selectedTable === table ? " is-selected" : ""}`} key={table}><div><button type="button" className="compiler-table-name" aria-expanded={expandedTable === table} onClick={() => inspect(table)}><span aria-hidden="true">{expandedTable === table ? "▾" : "▸"}</span><span>{table}</span></button><button className="compiler-insert" type="button" onClick={() => insertTable(table)} title={`Insert ${table} into query`}>＋</button></div>{expandedTable === table && <ul>{columns.map((column) => <li key={column}><span aria-hidden="true">↳</span>{column}</li>)}</ul>}</div>)}</aside>
      <ResizeBar label="Resize database panel" onResize={(delta) => resizeColumns(0, delta)} />
      <div className="compiler-main"><div className="compiler-toolbar"><div><span className="compiler-file-dot" /> query.sql <span className="compiler-unsaved">SQLite</span></div><div className="compiler-toolbar-actions"><button type="button" className="compiler-quiet-button" onClick={reset} disabled={busy}>Reset database</button><button type="button" className="compiler-run" onClick={runQuery} disabled={busy}>{busy ? "Working…" : "▶ Run SQL"}<kbd>Ctrl ↵</kbd></button></div></div><div className="compiler-editor-wrap" style={{ flexBasis: `${editorHeight}%` }}><label className="sr-only" id="sql-query-label">SQL query editor</label><p id="sql-helper" className="sr-only">Edit your SQL query and select Run SQL to see results. Press Control and Enter to run.</p><SqlCodeEditor value={query} schema={schema} wrapLines onChange={setQuery} insertRequest={insert} />{!busy && !Object.keys(schema).length && <p className="compiler-loading">Preparing editor…</p>}</div><ResizeBar label="Resize editor and output" vertical onResize={(delta) => resizeEditor(delta)} /><div className="compiler-results"><div className="compiler-results-head"><div><h2>Output</h2><span>{notice}{elapsed !== null && results.length ? ` · ${elapsed} ms` : ""}</span></div><button className="compiler-quiet-button" type="button" onClick={() => { setResults([]); setError(""); }}>Clear output</button></div>{error ? <div className="compiler-error" role="alert"><strong>Query error</strong><p>{error}</p></div> : results.length ? <><div className="compiler-result-tabs" role="tablist" aria-label="Query results">{results.map((_, index) => <button type="button" key={index} role="tab" aria-selected={activeTab === index} onClick={() => setActiveTab(index)}>Result {index + 1}</button>)}</div><ResultTable result={results[activeTab]} empty="Query completed with no rows returned." /></> : <div className="compiler-empty"><strong>No query output yet</strong><p>Run a SQL statement to see its result here.</p></div>}</div></div>
      <ResizeBar label="Resize data panel" onResize={(delta) => resizeColumns(1, delta)} />
      <aside className="compiler-data" aria-label="Selected table data"><div className="compiler-panel-title"><span>{selectedTable ?? "Table data"}</span>{selectedTable && <span className="compiler-count">Sample rows</span>}</div>{!selectedTable ? <div className="compiler-empty"><strong>Select a table</strong><p>Choose a table in the database panel to view its data.</p></div> : preview?.table === selectedTable ? <ResultTable result={{ columns: preview.headers, rows: preview.rows }} empty="This table has no rows yet." /> : <p className="compiler-loading" role="status">Loading table data…</p>}</aside>
    </section>
    <section className="compiler-seo-copy" aria-labelledby="compiler-about"><h2 id="compiler-about">Run SQL online for free</h2><p>Querio’s free online SQL compiler gives you a ready-to-use SQLite database in your browser. Write a query, run it, and inspect the results alongside the available tables. Your SQL and data stay in this browser session.</p><h2>How to use the SQL editor</h2><ol><li>Choose a table from the schema or preview its sample rows.</li><li>Write or edit a SQLite query in the editor.</li><li>Select <strong>Run SQL</strong> to view your results. You can also create and modify tables for the current session.</li></ol><p>Want guided practice? Continue with <a href="/learn">free SQL lessons</a> or <a href="/practice">SQL practice questions</a>.</p></section>
    <footer><a className="footer-brand" href="/">querio<span>.</span></a><span>Free SQL tools for learning and practice.</span><a href="/learn">Explore SQL lessons</a></footer>
  </main>;
}

function ResultTable({ result, empty, compact = false }: { result: Result; empty: string; compact?: boolean }) {
  if (!result.columns.length) return <p className="compiler-no-rows">{empty}</p>;
  return <div className={compact ? "compiler-table-scroll compact" : "compiler-table-scroll"}><table><thead><tr>{result.columns.map((column, index) => <th key={`${column}-${index}`}>{column}</th>)}</tr></thead><tbody>{result.rows.map((row, index) => <tr key={index}>{row.map((cell, column) => <td key={column}>{cell === null ? <span className="compiler-null">NULL</span> : String(cell)}</td>)}</tr>)}</tbody></table>{!result.rows.length && <p className="compiler-no-rows">{empty}</p>}</div>;
}

function ResizeBar({ label, vertical = false, onResize }: { label: string; vertical?: boolean; onResize: (delta: number) => void }) {
  const start = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const parent = event.currentTarget.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    let previous = vertical ? event.clientY : event.clientX;
    const move = (moveEvent: PointerEvent) => {
      const coordinate = vertical ? moveEvent.clientY : moveEvent.clientX;
      const size = vertical ? rect.height : rect.width;
      onResize((coordinate - previous) / size * 100);
      previous = coordinate;
    };
    const end = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); document.body.classList.remove("workspace-resizing"); };
    document.body.classList.add("workspace-resizing");
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", end, { once: true });
  };
  return <div className={`compiler-resize${vertical ? " vertical" : ""}`} role="separator" tabIndex={0} aria-label={label} aria-orientation={vertical ? "horizontal" : "vertical"} onPointerDown={start} onKeyDown={(event) => { if (event.key === (vertical ? "ArrowUp" : "ArrowLeft")) onResize(-2); if (event.key === (vertical ? "ArrowDown" : "ArrowRight")) onResize(2); }} />;
}
