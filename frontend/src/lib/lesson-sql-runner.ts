import { loadDatasetManifest } from "@/lib/content";
import type { QueryResultData, SqlWorkerResponse } from "@/features/practice/sql-worker-protocol";

const QUERY_TIMEOUT_MS = 5_000;
const INITIALIZATION_TIMEOUT_MS = 15_000;

interface PendingQuery {
  resolve: (result: QueryResultData) => void;
  reject: (error: Error) => void;
  timeoutId: number;
}

let worker: Worker | null = null;
let initialized = false;
let initialization: Promise<void> | null = null;
let resolveInitialization: (() => void) | null = null;
let rejectInitialization: ((error: Error) => void) | null = null;
let initializationTimeout: number | null = null;
let nextRequestId = 0;
const pending = new Map<number, PendingQuery>();

function clearWorker(error: Error) {
  if (initializationTimeout !== null) window.clearTimeout(initializationTimeout);
  initializationTimeout = null;
  worker?.terminate();
  worker = null;
  initialized = false;
  initialization = null;
  rejectInitialization?.(error);
  resolveInitialization = null;
  rejectInitialization = null;
  pending.forEach((request) => {
    window.clearTimeout(request.timeoutId);
    request.reject(error);
  });
  pending.clear();
}

function onWorkerMessage(message: SqlWorkerResponse) {
  if (message.type === "ready") {
    if (initializationTimeout !== null) window.clearTimeout(initializationTimeout);
    initializationTimeout = null;
    initialized = true;
    initialization = null;
    resolveInitialization?.();
    resolveInitialization = null;
    rejectInitialization = null;
    return;
  }
  if (message.type === "initialization_error") {
    clearWorker(new Error(message.message));
    return;
  }
  if (message.type !== "query_result" && message.type !== "query_error") return;
  const request = pending.get(message.requestId);
  if (!request) return;
  pending.delete(message.requestId);
  window.clearTimeout(request.timeoutId);
  if (message.type === "query_result") {
    request.resolve({ columns: message.columns, rows: message.rows, truncated: message.truncated, elapsedMs: message.elapsedMs });
  } else {
    request.reject(new Error(message.message));
  }
}

async function ensureWorker() {
  if (initialized && worker) return worker;
  if (initialization) {
    await initialization;
    if (worker && initialized) return worker;
  }

  const currentWorker = new Worker(new URL("../workers/sql.worker.ts", import.meta.url), { type: "module" });
  worker = currentWorker;
  initialization = new Promise<void>((resolve, reject) => {
    resolveInitialization = resolve;
    rejectInitialization = reject;
  });
  initializationTimeout = window.setTimeout(() => clearWorker(new Error("The practice database is taking too long to load. Check your connection and try again.")), INITIALIZATION_TIMEOUT_MS);
  currentWorker.onmessage = (event: MessageEvent<SqlWorkerResponse>) => onWorkerMessage(event.data);
  currentWorker.onerror = () => clearWorker(new Error("The SQLite worker stopped unexpectedly. Try running the example again."));

  void loadDatasetManifest().then((manifest) => {
    if (worker !== currentWorker) return;
    currentWorker.postMessage({ type: "initialize", databaseUrl: manifest.database.url, wasmUrl: manifest.runtime.wasm_url });
  }).catch((error: unknown) => {
    clearWorker(error instanceof Error ? error : new Error("The practice database could not be loaded."));
  });

  try {
    await initialization;
  } catch (error) {
    throw error instanceof Error ? error : new Error("The SQLite database could not be initialized.");
  }
  if (!worker || !initialized) throw new Error("The SQLite database could not be initialized. Try again.");
  return worker;
}

export async function runLessonQuery(sql: string): Promise<QueryResultData> {
  const activeWorker = await ensureWorker();
  const requestId = ++nextRequestId;
  return new Promise((resolve, reject) => {
    const timeoutId = window.setTimeout(() => clearWorker(new Error("This query took too long. Try limiting the result or simplifying the query.")), QUERY_TIMEOUT_MS);
    pending.set(requestId, { resolve, reject, timeoutId });
    activeWorker.postMessage({ type: "execute", requestId, sql });
  });
}
