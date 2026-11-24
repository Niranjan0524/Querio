import initSqlJs from "sql.js";
import type {
  ExecuteQueryRequest,
  InspectTableRequest,
  InitializeWorkerRequest,
  SqlWorkerRequest,
  SqlWorkerResponse,
} from "../features/practice/sql-worker-protocol";

const MAX_RESULT_ROWS = 200;
const MAX_RESULT_CHARS = 250_000;
const MAX_CELL_CHARS = 8_192;

type WorkerScope = {
  addEventListener(type: "message", listener: (event: MessageEvent<SqlWorkerRequest>) => void): void;
  postMessage(message: SqlWorkerResponse): void;
};

const workerScope = self as unknown as WorkerScope;
let sqlModule: initSqlJs.SqlJsStatic | null = null;
let baselineBytes: Uint8Array | null = null;

function post(message: SqlWorkerResponse) {
  workerScope.postMessage(message);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The query could not be completed.";
}

async function initialize(request: InitializeWorkerRequest) {
  try {
    const response = await fetch(request.databaseUrl);
    if (!response.ok) {
      throw new Error(`Dataset download failed (${response.status}).`);
    }

    const bytes = new Uint8Array(await response.arrayBuffer());
    const initializedSql = await initSqlJs({
      locateFile: () => request.wasmUrl,
      useOldExtensionFunctions: true,
    });
    const database = new initializedSql.Database(bytes);
    const tableCountResult = database.exec(
      "SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    );
    const tableCount = Number(tableCountResult[0]?.values[0]?.[0] ?? 0);
    database.close();

    sqlModule = initializedSql;
    baselineBytes = bytes;
    post({ type: "ready", tableCount });
  } catch (error) {
    post({ type: "initialization_error", message: errorMessage(error) });
  }
}

function normalizeCell(value: initSqlJs.SqlValue): { value: string | number | null; truncated: boolean } {
  if (value instanceof Uint8Array) {
    return { value: `[BLOB: ${value.byteLength} bytes]`, truncated: false };
  }
  if (typeof value === "string" && value.length > MAX_CELL_CHARS) {
    return { value: `${value.slice(0, MAX_CELL_CHARS)}… [cell truncated]`, truncated: true };
  }
  return { value, truncated: false };
}

function quoteIdentifier(identifier: string) {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function inspectTable(request: InspectTableRequest) {
  let database: initSqlJs.Database | null = null;
  try {
    if (!sqlModule || !baselineBytes) {
      throw new Error("The practice database is still loading. Try again shortly.");
    }

    database = new sqlModule.Database(baselineBytes);
    const availableTables = database.exec(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    )[0]?.values ?? [];
    if (!availableTables.some(([name]) => name === request.tableName)) {
      throw new Error("That table is not in the selected practice dataset.");
    }

    const quotedName = quoteIdentifier(request.tableName);
    const schemaRows = database.exec(`PRAGMA table_info(${quotedName})`)[0]?.values ?? [];
    const schemaColumns = schemaRows.map((row) => ({
      name: String(row[1] ?? ""),
      type: String(row[2] ?? ""),
      notNull: Boolean(row[3]),
      primaryKey: Boolean(row[5]),
    }));
    const sample = database.exec(`SELECT * FROM ${quotedName} LIMIT 13`)[0];
    const normalizedRows = (sample?.values ?? []).map((row) => row.map(normalizeCell));
    const sampleRows = normalizedRows.slice(0, 12).map((row) => row.map((cell) => cell.value));

    post({
      type: "table_preview",
      requestId: request.requestId,
      tableName: request.tableName,
      schemaColumns,
      sampleColumns: sample?.columns ?? [],
      sampleRows,
      truncated: normalizedRows.length > 12 || normalizedRows.some((row) => row.some((cell) => cell.truncated)),
    });
  } catch (error) {
    post({
      type: "table_error",
      requestId: request.requestId,
      tableName: request.tableName,
      message: errorMessage(error),
    });
  } finally {
    database?.close();
  }
}

function execute(request: ExecuteQueryRequest) {
  const startedAt = performance.now();
  let database: initSqlJs.Database | null = null;
  let statement: initSqlJs.Statement | null = null;

  try {
    if (!sqlModule || !baselineBytes) {
      throw new Error("The practice database is still loading. Try again shortly.");
    }
    if (!request.sql.trim()) {
      throw new Error("Enter a SQL statement to run.");
    }

    database = new sqlModule.Database(baselineBytes);
    const statements = database.iterateStatements(request.sql);
    const first = statements.next();
    if (first.done) throw new Error("Enter one SQL statement to run.");
    statement = first.value;
    const second = statements.next();
    if (!second.done) {
      second.value.free();
      throw new Error("Run one SQL statement at a time.");
    }

    const columns = statement.getColumnNames();
    const rows: Array<Array<string | number | null>> = [];
    let serializedChars = 0;
    let truncated = false;

    while (statement.step()) {
      if (rows.length >= MAX_RESULT_ROWS) {
        truncated = true;
        break;
      }

      const normalizedRow = statement.get().map(normalizeCell);
      const row = normalizedRow.map((cell) => cell.value);
      const rowChars = JSON.stringify(row).length;
      if (serializedChars + rowChars > MAX_RESULT_CHARS) {
        truncated = true;
        break;
      }

      rows.push(row);
      serializedChars += rowChars;
      truncated ||= normalizedRow.some((cell) => cell.truncated);
    }

    post({
      type: "query_result",
      requestId: request.requestId,
      columns,
      rows,
      truncated,
      elapsedMs: Math.round(performance.now() - startedAt),
    });
  } catch (error) {
    post({
      type: "query_error",
      requestId: request.requestId,
      message: errorMessage(error),
      elapsedMs: Math.round(performance.now() - startedAt),
    });
  } finally {
    statement?.free();
    database?.close();
  }
}

workerScope.addEventListener("message", (event) => {
  if (event.data.type === "initialize") {
    void initialize(event.data);
  } else if (event.data.type === "inspect_table") {
    inspectTable(event.data);
  } else {
    execute(event.data);
  }
});
