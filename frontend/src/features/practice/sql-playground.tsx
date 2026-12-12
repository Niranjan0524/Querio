"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadDatasetManifest, normalizeReferenceQuestion, type DatasetManifest, type ReferenceQuestion } from "@/lib/content";
import { recordQuestionAttempt } from "@/features/progress/progress-store";
import type { ProgressScope } from "@/features/progress/progress-store";
import { useAuth } from "@/features/account/auth-context";
import { trackAnalyticsEvent } from "@/features/analytics/analytics";
import { DatabasePanel, PlaygroundCard, type PracticeEngineState, type PracticeQueryOutput } from "./workspace-panels";
import { QuestionContextTabs } from "./question-context-tabs";
import { PracticeWorkspaceLayout } from "./workspace-layout";
import type {
  DatabaseSchema,
  InputTablePreview,
  QueryResultData,
  SqlWorkerResponse,
  TablePreviewMessage,
} from "./sql-worker-protocol";

const QUERY_TIMEOUT_MS = 3_000;
const INITIAL_QUERY = `SELECT name, city, credit_score
FROM customers
ORDER BY credit_score DESC
LIMIT 10;`;

interface SqlPlaygroundProps {
  activeQuestion: ReferenceQuestion | null;
  deferUntilVisible?: boolean;
}

const EMPTY_TABLE_GROUPS: DatasetManifest["database"]["table_groups"] = [];
const EMPTY_SCHEMA: Record<string, string[]> = {};
const EMPTY_SCHEMA_DETAILS: DatabaseSchema = {};
const inputPreviewCache = new Map<string, InputTablePreview>();

function relatedTableNames(question: ReferenceQuestion | null, groups: DatasetManifest["database"]["table_groups"]) {
  if (!question) return groups.flatMap((group) => group.tables);
  const available = new Set(groups.flatMap((group) => group.tables).map((name) => name.toLocaleLowerCase()));
  const references = question.solution_sql.matchAll(/\b(?:FROM|JOIN)\s+([`"\[]?[A-Za-z_][\w$]*[`"\]]?)/gi);
  const tables = new Set<string>();
  for (const match of references) {
    const name = match[1].replace(/^[`"\[]|[`"\]]$/g, "").toLocaleLowerCase();
    if (available.has(name)) tables.add(name);
  }
  return [...tables];
}

export function SqlPlayground({ activeQuestion: inputQuestion, deferUntilVisible = false }: SqlPlaygroundProps) {
  const activeQuestion = inputQuestion ? normalizeReferenceQuestion(inputQuestion) : null;
  const { user } = useAuth();
  const workspaceRef = useRef<HTMLDivElement>(null);
  const [workspaceVisible, setWorkspaceVisible] = useState(!deferUntilVisible);
  const progressScopeRef = useRef<ProgressScope>({ type: "guest" });
  progressScopeRef.current = user ? { type: "account", userId: user.id } : { type: "guest" };
  const workerRef = useRef<Worker | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const expectedTimeoutRef = useRef<number | null>(null);
  const requestIdRef = useRef(0);
  const tableInsertIdRef = useRef(0);
  const activeQueryIdRef = useRef<number | null>(null);
  const activeExpectedIdRef = useRef<number | null>(null);
  const activeQuestionRef = useRef(activeQuestion);
  activeQuestionRef.current = activeQuestion;
  const requestExpectedRef = useRef<(sql: string) => void>(() => {});
  const expectedRetryDisabledRef = useRef(false);
  const activePreviewIdRef = useRef<number | null>(null);
  const activeInputPreviewsIdRef = useRef<number | null>(null);
  const previousQuestionIdRef = useRef<string | null>(activeQuestion?.id ?? null);
  const questionTimingRef = useRef<{ questionId: string; elapsedMs: number; activeSince: number | null } | null>(null);
  const selectedTableRef = useRef<string | null>(null);
  const requestPreviewRef = useRef<(tableName: string) => void>(() => {});
  const requestInputPreviewsRef = useRef<(tableNames: string[]) => void>(() => {});
  const [generation, setGeneration] = useState(0);
  const [engineState, setEngineState] = useState<PracticeEngineState>("loading");
  const [tableCount, setTableCount] = useState<number | null>(null);
  const [schema, setSchema] = useState<Record<string, string[]>>(EMPTY_SCHEMA);
  const [schemaDetails, setSchemaDetails] = useState<DatabaseSchema>(EMPTY_SCHEMA_DETAILS);
  const [tableRowCounts, setTableRowCounts] = useState<Record<string, number>>({});
  const [manifest, setManifest] = useState<DatasetManifest | null>(null);
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [tablePreview, setTablePreview] = useState<TablePreviewMessage | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [inputTablePreviews, setInputTablePreviews] = useState<Record<string, InputTablePreview>>({});
  const [inputPreviewsLoading, setInputPreviewsLoading] = useState(false);
  const [query, setQuery] = useState(activeQuestion ? "" : INITIAL_QUERY);
  const [insertRequest, setInsertRequest] = useState<{ id: number; text: string } | null>(null);
  const [databaseOpen, setDatabaseOpen] = useState(true);
  const [output, setOutput] = useState<PracticeQueryOutput | null>(null);
  const [running, setRunning] = useState(false);
  const [checking, setChecking] = useState(false);
  const [expectedOutput, setExpectedOutput] = useState<{ status: "idle" | "loading" | "ready" | "error"; result?: QueryResultData; message?: string }>({ status: activeQuestion ? "loading" : "idle" });

  useEffect(() => {
    if (!deferUntilVisible || workspaceVisible) return;
    const element = workspaceRef.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setWorkspaceVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setWorkspaceVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "240px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [deferUntilVisible, workspaceVisible]);

  useEffect(() => {
    const question = activeQuestion;
    if (!question) return;
    const timing = { questionId: question.id, elapsedMs: 0, activeSince: document.hidden ? null : performance.now() };
    questionTimingRef.current = timing;
    trackAnalyticsEvent("question_opened", { question_id: question.id, topic: question.topic });
    const onVisibilityChange = () => {
      if (document.hidden && timing.activeSince !== null) {
        timing.elapsedMs += performance.now() - timing.activeSince;
        timing.activeSince = null;
      } else if (!document.hidden && timing.activeSince === null) {
        timing.activeSince = performance.now();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (timing.activeSince !== null) timing.elapsedMs += performance.now() - timing.activeSince;
      trackAnalyticsEvent("question_left", { question_id: question.id, topic: question.topic, active_seconds: Math.round(timing.elapsedMs / 1000) });
      if (questionTimingRef.current === timing) questionTimingRef.current = null;
    };
  }, [activeQuestion?.id]);

  useEffect(() => {
    if (previousQuestionIdRef.current === activeQuestion?.id) return;
    previousQuestionIdRef.current = activeQuestion?.id ?? null;
    const nextTableNames = [...new Set(activeQuestion?.tables ?? [])];
    setInputTablePreviews(Object.fromEntries(nextTableNames.flatMap((name) => {
      const preview = inputPreviewCache.get(name);
      return preview ? [[name, preview]] : [];
    })));
    setInputPreviewsLoading(Boolean(activeQuestion && nextTableNames.some((name) => !inputPreviewCache.has(name))));
    setQuery("");
    setOutput(null);
    setChecking(false);
    expectedRetryDisabledRef.current = false;
    setExpectedOutput(activeQuestion ? { status: "loading" } : { status: "idle" });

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
    } else if (activeQuestion && engineState === "ready") {
      requestExpectedRef.current(activeQuestion.solution_sql);
      requestInputPreviewsRef.current(activeQuestion.tables);
    }
  }, [activeQuestion?.id]);

  useEffect(() => {
    if (deferUntilVisible && !workspaceVisible) return;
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
    const requestInputTablePreviews = (tableNames: string[]) => {
      const names = [...new Set(tableNames)];
      const known = Object.fromEntries(names.flatMap((name) => {
        const preview = inputPreviewCache.get(name);
        return preview ? [[name, preview]] : [];
      }));
      setInputTablePreviews(known);
      const missingNames = names.filter((name) => !inputPreviewCache.has(name));
      if (!missingNames.length || !activeQuestionRef.current) {
        setInputPreviewsLoading(false);
        return;
      }
      const requestId = ++requestIdRef.current;
      activeInputPreviewsIdRef.current = requestId;
      setInputPreviewsLoading(true);
      worker.postMessage({ type: "inspect_tables", requestId, tableNames: missingNames });
    };
    const requestExpectedOutput = (sql: string) => {
      const requestId = ++requestIdRef.current;
      activeExpectedIdRef.current = requestId;
      setExpectedOutput({ status: "loading" });
      worker.postMessage({ type: "load_expected", requestId, sql });
      if (expectedTimeoutRef.current !== null) window.clearTimeout(expectedTimeoutRef.current);
      expectedTimeoutRef.current = window.setTimeout(() => {
        if (activeExpectedIdRef.current !== requestId) return;
        activeExpectedIdRef.current = null;
        expectedTimeoutRef.current = null;
        expectedRetryDisabledRef.current = true;
        worker.terminate();
        if (workerRef.current === worker) workerRef.current = null;
        setExpectedOutput({ status: "error", message: "Expected output took too long to load. You can continue practicing; try another question to reload the database." });
        setEngineState("restarting");
        setGeneration((current) => current + 1);
      }, QUERY_TIMEOUT_MS);
    };
    requestExpectedRef.current = requestExpectedOutput;
    requestPreviewRef.current = requestTablePreview;
    requestInputPreviewsRef.current = requestInputTablePreviews;

    worker.onmessage = (event: MessageEvent<SqlWorkerResponse>) => {
      const message = event.data;
      if (message.type === "ready") {
        setTableCount(message.tableCount);
        setSchema(message.schema);
        setSchemaDetails(message.schemaDetails);
        setTableRowCounts(message.tableRowCounts);
        setEngineState("ready");
        if (selectedTableRef.current) requestTablePreview(selectedTableRef.current);
        const question = activeQuestionRef.current;
        if (question) {
          if (!expectedRetryDisabledRef.current) requestExpectedRef.current(question.solution_sql);
          requestInputPreviewsRef.current(question.tables);
        }
        return;
      }
      if (message.type === "initialization_error") {
        setEngineState("error");
        setPreviewLoading(false);
        setPreviewError(message.message);
        setInputPreviewsLoading(false);
        setInputTablePreviews(Object.fromEntries((activeQuestionRef.current?.tables ?? []).map((tableName) => [tableName, {
          tableName, sampleColumns: [], sampleRows: [], truncated: false, error: message.message,
        }])));
        setOutput({ type: "query_error", requestId: 0, message: message.message, elapsedMs: 0 });
        setExpectedOutput({ status: "error", message: "The practice database could not be loaded, so expected output is unavailable." });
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
      if (message.type === "table_previews") {
        if (message.requestId !== activeInputPreviewsIdRef.current) return;
        for (const preview of message.previews) {
          if (!preview.error) inputPreviewCache.set(preview.tableName, preview);
        }
        const question = activeQuestionRef.current;
        const names = question ? [...new Set(question.tables)] : [];
        setInputTablePreviews(Object.fromEntries(names.flatMap((name) => {
          const preview = inputPreviewCache.get(name);
          const failedPreview = message.previews.find((item) => item.tableName === name && item.error);
          const available = preview ?? failedPreview;
          return available ? [[name, available]] : [];
        })));
        setInputPreviewsLoading(false);
        activeInputPreviewsIdRef.current = null;
        return;
      }
      if (message.type === "expected_result") {
        if (message.requestId !== activeExpectedIdRef.current) return;
        if (expectedTimeoutRef.current !== null) window.clearTimeout(expectedTimeoutRef.current);
        expectedTimeoutRef.current = null;
        activeExpectedIdRef.current = null;
        setExpectedOutput({ status: "ready", result: message.result });
        return;
      }
      if (message.type === "expected_error") {
        if (message.requestId !== activeExpectedIdRef.current) return;
        if (expectedTimeoutRef.current !== null) window.clearTimeout(expectedTimeoutRef.current);
        expectedTimeoutRef.current = null;
        activeExpectedIdRef.current = null;
        setExpectedOutput({ status: "error", message: message.message });
        return;
      }
      if (message.requestId !== activeQueryIdRef.current) return;

      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      if (expectedTimeoutRef.current !== null) {
        window.clearTimeout(expectedTimeoutRef.current);
        expectedTimeoutRef.current = null;
      }
      setRunning(false);
      setChecking(false);
      activeQueryIdRef.current = null;
      setOutput(message);
      const question = activeQuestionRef.current;
      if (message.type === "query_result" || message.type === "answer_check_result" || message.type === "answer_check_error") {
        trackAnalyticsEvent("query_run", { question_id: question?.id, is_sample: !question });
      }
      if (message.type === "answer_check_result") {
        trackAnalyticsEvent("answer_checked", { question_id: question?.id, correct: message.correct });
        if (message.correct && question) {
          const timing = questionTimingRef.current;
          const elapsedMs = timing?.questionId === question.id
            ? timing.elapsedMs + (timing.activeSince === null ? 0 : performance.now() - timing.activeSince)
            : 0;
          trackAnalyticsEvent("question_solved", { question_id: question.id, topic: question.topic, active_seconds: Math.round(elapsedMs / 1000) });
        }
      }
      if (question && message.type === "query_result") {
        void recordQuestionAttempt(question, false, progressScopeRef.current).catch(() => {});
      } else if (question && message.type === "answer_check_result") {
        void recordQuestionAttempt(question, message.correct, progressScopeRef.current).catch(() => {});
      } else if (question && message.type === "answer_check_error" && message.candidate) {
        void recordQuestionAttempt(question, false, progressScopeRef.current).catch(() => {});
      }
    };

    worker.onerror = () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      if (expectedTimeoutRef.current !== null) {
        window.clearTimeout(expectedTimeoutRef.current);
        expectedTimeoutRef.current = null;
      }
      setRunning(false);
      setEngineState("error");
      setPreviewLoading(false);
      setPreviewError("The SQL worker stopped unexpectedly.");
      setInputPreviewsLoading(false);
      setInputTablePreviews(Object.fromEntries((activeQuestionRef.current?.tables ?? []).map((tableName) => [tableName, {
        tableName, sampleColumns: [], sampleRows: [], truncated: false, error: "The database preview stopped unexpectedly.",
      }])));
      setChecking(false);
      activeQueryIdRef.current = null;
      activeExpectedIdRef.current = null;
      setExpectedOutput((current) => current.status === "loading" ? { status: "error", message: "The SQL worker stopped before expected output could be loaded." } : current);
      setOutput({ type: "query_error", requestId: 0, message: "The SQL worker stopped unexpectedly.", elapsedMs: 0 });
    };

    void loadDatasetManifest()
      .then((manifest) => {
        if (disposed) return;
        setManifest(manifest);
        const firstTable = activeQuestionRef.current ? null : manifest.database.table_groups.flatMap((group) => group.tables).find((table) => table === "customers") ?? relatedTableNames(null, manifest.database.table_groups)[0] ?? null;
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
        setExpectedOutput({ status: "error", message: "The practice database could not be loaded, so expected output is unavailable." });
      });

    return () => {
      disposed = true;
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
      if (expectedTimeoutRef.current !== null) window.clearTimeout(expectedTimeoutRef.current);
      worker.terminate();
      if (requestPreviewRef.current === requestTablePreview) requestPreviewRef.current = () => {};
      if (requestInputPreviewsRef.current === requestInputTablePreviews) requestInputPreviewsRef.current = () => {};
      if (requestExpectedRef.current === requestExpectedOutput) requestExpectedRef.current = () => {};
      if (workerRef.current === worker) workerRef.current = null;
    };
  }, [generation, deferUntilVisible, workspaceVisible]);

  const sendQuery = useCallback((check: boolean) => {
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
  }, [activeQuestion, engineState, query, running]);

  const selectTable = useCallback((tableName: string) => {
    if (selectedTableRef.current === tableName) {
      selectedTableRef.current = null;
      setSelectedTable(null);
      setTablePreview(null);
      setPreviewLoading(false);
      setPreviewError(null);
      return;
    }
    selectedTableRef.current = tableName;
    setSelectedTable(tableName);
    setTablePreview(null);
    setPreviewError(null);
    if (engineState === "ready") {
      requestPreviewRef.current(tableName);
    } else {
      setPreviewLoading(true);
    }
  }, [engineState]);

  const toggleDatabase = useCallback(() => setDatabaseOpen((open) => !open), []);
  const insertTableName = useCallback((tableName: string) => {
    const identifier = `"${tableName.replace(/"/g, '""')}"`;
    setInsertRequest({ id: ++tableInsertIdRef.current, text: identifier });
  }, []);
  const trySampleQuery = useCallback((tableName: string) => {
    const safeTableName = tableName.replace(/"/g, '""');
    setQuery(`SELECT *\nFROM "${safeTableName}"\nLIMIT 10;`);
    setOutput(null);
    document.getElementById("practice")?.scrollIntoView({ behavior: "smooth", block: "center" });
    document.querySelector<HTMLElement>(".playground-card .cm-content")?.focus({ preventScroll: true });
  }, []);
  const runQuery = useCallback(() => sendQuery(false), [sendQuery]);
  const checkAnswer = useCallback(() => sendQuery(true), [sendQuery]);
  const retryWorker = useCallback(() => {
    setOutput(null);
    setEngineState("loading");
    setPreviewError(null);
    setPreviewLoading(selectedTableRef.current !== null);
    setGeneration((current) => current + 1);
  }, []);

  const ready = engineState === "ready";
  const visibleTableGroups = useMemo(() => {
    if (!manifest) return EMPTY_TABLE_GROUPS;
    const names = new Set(relatedTableNames(activeQuestion, manifest.database.table_groups));
    return manifest.database.table_groups.filter((group) => group.tables.some((table) => names.has(table.toLocaleLowerCase())));
  }, [activeQuestion, manifest]);
  const displayGroups = activeQuestion ? visibleTableGroups : manifest?.database.table_groups ?? EMPTY_TABLE_GROUPS;

  if (deferUntilVisible && !workspaceVisible) return (
    <div className="practice-workspace sample-workspace sample-workspace-deferred" ref={workspaceRef}>
      <section className="sample-workspace-deferred-card" aria-label="Sample SQL workspace">
        <span className="detail-label">Browser SQL workspace</span>
        <p>Load the sample database when you’re ready to try a query.</p>
        <button className="secondary-link" onClick={() => setWorkspaceVisible(true)} type="button">Load SQL workspace</button>
      </section>
    </div>
  );

  return (
    <div className={`practice-workspace ${activeQuestion ? "ide-workspace" : "sample-workspace"}`} ref={workspaceRef}>
      {activeQuestion ? <PracticeWorkspaceLayout visiblePanes={["problem", "editor"]} panes={{
        problem: <QuestionContextTabs key={activeQuestion.id} question={activeQuestion} expected={expectedOutput} groups={displayGroups} schema={schemaDetails} tablePreviews={inputTablePreviews} previewsLoading={inputPreviewsLoading} />,
        editor: <PlaygroundCard activeQuestion={activeQuestion} engineState={engineState} tableCount={tableCount} schema={schema} insertRequest={insertRequest} query={query} output={output} expectedOutput={expectedOutput} running={running} checking={checking} ready={ready} onQueryChange={setQuery} onRun={runQuery} onCheck={checkAnswer} onRetry={retryWorker} />,
        tables: null,
        details: null,
      }} /> : <>
        <DatabasePanel activeQuestion={null} manifest={manifest} groups={displayGroups} databaseOpen={databaseOpen} selectedTable={selectedTable} preview={tablePreview} loading={previewLoading} error={previewError} onToggle={toggleDatabase} onSelectTable={selectTable} schemaDetails={schemaDetails} tableRowCounts={tableRowCounts} onUseTable={insertTableName} onTrySampleQuery={trySampleQuery} />
        <PlaygroundCard activeQuestion={null} engineState={engineState} tableCount={tableCount} schema={schema} insertRequest={insertRequest} query={query} output={output} expectedOutput={expectedOutput} running={running} checking={checking} ready={ready} onQueryChange={setQuery} onRun={runQuery} onCheck={checkAnswer} onRetry={retryWorker} />
      </>}
    </div>
  );
}
