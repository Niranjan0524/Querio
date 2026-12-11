import initSqlJs from "sql.js";
import type {
  CheckAnswerRequest,
  InspectTablesRequest,
  ExecuteQueryRequest,
  LoadExpectedRequest,
  InspectTableRequest,
  InitializeWorkerRequest,
  QueryResultData,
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
  if (error instanceof Error) return error.message;
  if (typeof error === "string" && error.trim()) return error;
  if (error !== null && typeof error === "object") {
    const message = Reflect.get(error, "message");
    if (typeof message === "string" && message.trim()) return message;
    try {
      const serialized = JSON.stringify(error);
      if (serialized && serialized !== "{}") return serialized;
    } catch {
      // Fall through to a safe generic message if the thrown object is circular.
    }
  }
  return "The query could not be completed.";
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
    const tableNames = database.exec(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )[0]?.values ?? [];
    const schema = Object.fromEntries(tableNames.map(([name]) => {
      const tableName = String(name);
      const columns = database.exec(`PRAGMA table_info(${quoteIdentifier(tableName)})`)[0]?.values ?? [];
      return [tableName, columns.map((column) => String(column[1] ?? ""))];
    }));
    const schemaDetails = Object.fromEntries(tableNames.map(([name]) => {
      const tableName = String(name);
      const columns = database.exec(`PRAGMA table_info(${quoteIdentifier(tableName)})`)[0]?.values ?? [];
      return [tableName, columns.map((column) => ({
        name: String(column[1] ?? ""),
        type: String(column[2] ?? ""),
        notNull: Boolean(column[3]),
        primaryKey: Boolean(column[5]),
      }))];
    }));
    const tableRowCounts = Object.fromEntries(tableNames.map(([name]) => {
      const tableName = String(name);
      const countResult = database.exec(`SELECT COUNT(*) FROM ${quoteIdentifier(tableName)}`);
      return [tableName, Number(countResult[0]?.values[0]?.[0] ?? 0)];
    }));
    database.close();

    sqlModule = initializedSql;
    baselineBytes = bytes;
    post({ type: "ready", tableCount, schema, schemaDetails, tableRowCounts });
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

function parseSqlDate(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const datePart = value.length === 10 ? `${value}T00:00:00Z` : value.replace(" ", "T") + (/[zZ]|[+-]\d\d:\d\d$/.test(value) ? "" : "Z");
  const parsed = new Date(datePart);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function registerDateCompatibility(database: initSqlJs.Database) {
  database.create_function("YEAR", (value: unknown) => parseSqlDate(value)?.getUTCFullYear() ?? null);
  database.create_function("MONTH", (value: unknown) => {
    const date = parseSqlDate(value);
    return date ? date.getUTCMonth() + 1 : null;
  });
  database.create_function("QUARTER", (value: unknown) => {
    const date = parseSqlDate(value);
    return date ? Math.floor(date.getUTCMonth() / 3) + 1 : null;
  });
  database.create_function("DATEDIFF", (left: unknown, right: unknown) => {
    const leftDate = parseSqlDate(left);
    const rightDate = parseSqlDate(right);
    return leftDate && rightDate ? Math.floor((leftDate.getTime() - rightDate.getTime()) / 86_400_000) : null;
  });
  database.create_function("DAYNAME", (value: unknown) => {
    const date = parseSqlDate(value);
    return date ? ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][date.getUTCDay()] : null;
  });
  database.create_function("DATE_FORMAT", (value: unknown, format: unknown) => {
    const date = parseSqlDate(value);
    if (!date || typeof format !== "string") return null;
    const replacements: Record<string, string> = {
      "%Y": String(date.getUTCFullYear()), "%y": String(date.getUTCFullYear()).slice(-2),
      "%m": String(date.getUTCMonth() + 1).padStart(2, "0"), "%c": String(date.getUTCMonth() + 1),
      "%d": String(date.getUTCDate()).padStart(2, "0"), "%e": String(date.getUTCDate()),
      "%H": String(date.getUTCHours()).padStart(2, "0"), "%i": String(date.getUTCMinutes()).padStart(2, "0"),
      "%s": String(date.getUTCSeconds()).padStart(2, "0"),
      "%b": ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][date.getUTCMonth()],
      "%M": ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][date.getUTCMonth()],
    };
    return format.replace(/%[YymcdeHisbM]/g, (token) => replacements[token] ?? token);
  });
}

function translateDateIntervals(sql: string) {
  // The imported questions use simple DATE_ADD/SUB(date, INTERVAL n unit) forms.
  // SQLite's DATE modifier provides the equivalent behavior for these date-only columns.
  return sql.replace(/DATE_(ADD|SUB)\(([^,]+),\s*INTERVAL\s+(\d+)\s+(DAY|MONTH|YEAR)\s*\)/gi, (_match, operation: string, date: string, count: string, unit: string) => {
    const sign = operation.toLowerCase() === "add" ? "+" : "-";
    return `DATE(${date.trim()}, '${sign}${count} ${unit.toLowerCase()}s')`;
  });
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

function inspectTables(request: InspectTablesRequest) {
  let database: initSqlJs.Database | null = null;
  try {
    if (!sqlModule || !baselineBytes) {
      throw new Error("The practice database is still loading. Try again shortly.");
    }
    database = new sqlModule.Database(baselineBytes);
    const availableTables = new Set((database.exec(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    )[0]?.values ?? []).map(([name]) => String(name)));

    const previews = [...new Set(request.tableNames)].map((tableName) => {
      try {
        if (!availableTables.has(tableName)) {
          throw new Error("This table is not in the selected practice dataset.");
        }
        const primaryKeyColumns = (database!.exec(`PRAGMA table_info(${quoteIdentifier(tableName)})`)[0]?.values ?? [])
          .filter((column) => Number(column[5]) > 0)
          .sort((left, right) => Number(left[5]) - Number(right[5]))
          .map((column) => quoteIdentifier(String(column[1])));
        const sampleOrder = primaryKeyColumns.length ? primaryKeyColumns.join(", ") : "rowid";
        const result = database!.exec(`SELECT * FROM ${quoteIdentifier(tableName)} ORDER BY ${sampleOrder} LIMIT 4`)[0];
        const normalizedRows = (result?.values ?? []).map((row) => row.map(normalizeCell));
        return {
          tableName,
          sampleColumns: result?.columns ?? [],
          sampleRows: normalizedRows.slice(0, 3).map((row) => row.map((cell) => cell.value)),
          truncated: normalizedRows.length > 3 || normalizedRows.some((row) => row.some((cell) => cell.truncated)),
        };
      } catch (error) {
        return { tableName, sampleColumns: [], sampleRows: [], truncated: false, error: errorMessage(error) };
      }
    });

    post({ type: "table_previews", requestId: request.requestId, previews });
  } catch (error) {
    post({
      type: "table_previews",
      requestId: request.requestId,
      previews: request.tableNames.map((tableName) => ({
        tableName,
        sampleColumns: [],
        sampleRows: [],
        truncated: false,
        error: errorMessage(error),
      })),
    });
  } finally {
    database?.close();
  }
}

function runSql(sql: string): QueryResultData {
  const startedAt = performance.now();
  let database: initSqlJs.Database | null = null;
  let statement: initSqlJs.Statement | null = null;
  try {
    if (!sqlModule || !baselineBytes) {
      throw new Error("The practice database is still loading. Try again shortly.");
    }
    if (!sql.trim()) {
      throw new Error("Enter a SQL statement to run.");
    }

    database = new sqlModule.Database(baselineBytes);
    registerDateCompatibility(database);
    const statements = database.iterateStatements(translateDateIntervals(sql));
    const first = statements.next();
    if (first.done) throw new Error("Enter one SQL statement to run.");
    statement = first.value;
    const columns = statement.getColumnNames();
    const rows: Array<Array<string | number | null>> = [];
    let serializedChars = 0;
    let truncated = false;
    let acceptMoreRows = true;

    while (statement.step()) {
      if (!acceptMoreRows) {
        truncated = true;
        continue;
      }
      if (rows.length >= MAX_RESULT_ROWS) {
        truncated = true;
        acceptMoreRows = false;
        continue;
      }

      const normalizedRow = statement.get().map(normalizeCell);
      const row = normalizedRow.map((cell) => cell.value);
      const rowChars = JSON.stringify(row).length;
      if (serializedChars + rowChars > MAX_RESULT_CHARS) {
        truncated = true;
        acceptMoreRows = false;
        continue;
      }

      rows.push(row);
      serializedChars += rowChars;
      truncated ||= normalizedRow.some((cell) => cell.truncated);
    }

    // sql.js closes the current statement when the iterator advances, so
    // finish reading the first statement before checking for a second one.
    statement = null;
    const second = statements.next();
    if (!second.done) {
      second.value.free();
      throw new Error("Run one SQL statement at a time.");
    }

    return {
      columns,
      rows,
      truncated,
      elapsedMs: Math.round(performance.now() - startedAt),
    };
  } catch (error) {
    throw new Error(errorMessage(error));
  } finally {
    statement?.free();
    database?.close();
  }
}

function execute(request: ExecuteQueryRequest) {
  try {
    const result = runSql(request.sql);
    post({ type: "query_result", requestId: request.requestId, ...result });
  } catch (error) {
    post({ type: "query_error", requestId: request.requestId, message: errorMessage(error), elapsedMs: 0 });
  }
}

function loadExpected(request: LoadExpectedRequest) {
  try {
    const result = runSql(request.sql);
    post({ type: "expected_result", requestId: request.requestId, result });
  } catch (error) {
    post({ type: "expected_error", requestId: request.requestId, message: `Expected output is unavailable in this SQLite engine: ${errorMessage(error)}` });
  }
}

function rowsEqual(left: Array<string | number | null>, right: Array<string | number | null>) {
  return left.length === right.length && left.every((value, index) => {
    const other = right[index];
    if (typeof value === "number" && typeof other === "number") {
      return Math.abs(value - other) <= 1e-9 * Math.max(1, Math.abs(value), Math.abs(other));
    }
    return value === other;
  });
}

function checkAnswer(request: CheckAnswerRequest) {
  const startedAt = performance.now();
  let candidate: QueryResultData | null = null;
  try {
    candidate = runSql(request.sql);
  } catch (error) {
    post({ type: "answer_check_error", requestId: request.requestId, candidate: null, message: `Your query could not run: ${errorMessage(error)}`, elapsedMs: Math.round(performance.now() - startedAt) });
    return;
  }

  if (candidate.truncated) {
    post({ type: "answer_check_error", requestId: request.requestId, candidate, message: "Your result is larger than the answer checker can compare. Reduce the result size and try again.", elapsedMs: Math.round(performance.now() - startedAt) });
    return;
  }

  let reference: QueryResultData;
  try {
    reference = runSql(request.referenceSql);
  } catch (error) {
    post({ type: "answer_check_error", requestId: request.requestId, candidate, message: `The reference answer is not compatible with this SQLite engine yet: ${errorMessage(error)}`, elapsedMs: Math.round(performance.now() - startedAt) });
    return;
  }
  if (reference.truncated) {
    post({ type: "answer_check_error", requestId: request.requestId, candidate, message: "The reference result exceeds the answer checker limit, so it could not be compared.", elapsedMs: Math.round(performance.now() - startedAt) });
    return;
  }

  const columnsMatch = candidate.columns.length === reference.columns.length && candidate.columns.every((column, index) => column === reference.columns[index]);
  const orderMatters = request.evaluation.require_row_order && !request.evaluation.tolerate_order_difference;
  let rowsMatch = candidate.rows.length === reference.rows.length;
  if (rowsMatch && orderMatters) {
    rowsMatch = candidate.rows.every((row, index) => rowsEqual(row, reference.rows[index]));
  } else if (rowsMatch) {
    const unmatched = [...reference.rows];
    rowsMatch = candidate.rows.every((row) => {
      const index = unmatched.findIndex((expected) => rowsEqual(row, expected));
      if (index < 0) return false;
      unmatched.splice(index, 1);
      return true;
    });
  }
  const correct = columnsMatch && rowsMatch;
  post({
    type: "answer_check_result",
    requestId: request.requestId,
    candidate,
    correct,
    feedback: correct ? "Your output matches the reference answer." : !columnsMatch ? "The result columns do not match the reference answer." : "The result rows do not match the reference answer.",
    elapsedMs: Math.round(performance.now() - startedAt),
  });
}

workerScope.addEventListener("message", (event) => {
  if (event.data.type === "initialize") {
    void initialize(event.data);
  } else if (event.data.type === "inspect_table") {
    inspectTable(event.data);
  } else if (event.data.type === "inspect_tables") {
    inspectTables(event.data);
  } else if (event.data.type === "check_answer") {
    checkAnswer(event.data);
  } else if (event.data.type === "load_expected") {
    loadExpected(event.data);
  } else if (event.data.type === "execute") {
    execute(event.data);
  }
});
