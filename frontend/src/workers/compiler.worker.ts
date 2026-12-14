import initSqlJs from "sql.js";

type Request = { type: "init"; databaseUrl: string; wasmUrl: string } | { type: "reset" } | { type: "run"; id: number; sql: string } | { type: "preview"; id: number; table: string };
const scope = self as unknown as { onmessage: ((event: MessageEvent<Request>) => void) | null; postMessage: (message: unknown) => void };
let db: initSqlJs.Database | null = null;
let baseline: Uint8Array | null = null;
const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;
function schema() {
  const names = db?.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")[0]?.values ?? [];
  return Object.fromEntries(names.map(([value]) => { const table = String(value); return [table, (db?.exec(`PRAGMA table_info(${quote(table)})`)[0]?.values ?? []).map((row) => String(row[1]))]; }));
}
scope.onmessage = async ({ data }) => {
  try {
    if (data.type === "init") {
      const [response, SQL] = await Promise.all([fetch(data.databaseUrl), initSqlJs({ locateFile: () => data.wasmUrl, useOldExtensionFunctions: true })]);
      if (!response.ok) throw new Error("The sample database could not be loaded.");
      db?.close(); baseline = new Uint8Array(await response.arrayBuffer()); db = new SQL.Database(baseline);
      scope.postMessage({ type: "ready", schema: schema() });
    } else if (!db) throw new Error("The database is still loading.");
    else if (data.type === "reset") {
      if (!baseline) throw new Error("The sample database could not be restored.");
      db.close(); db = new (await initSqlJs({ locateFile: () => "/wasm/sql.js/1.16.0/sql-wasm.wasm", useOldExtensionFunctions: true })).Database(baseline);
      scope.postMessage({ type: "ready", schema: schema() });
    }
    else if (data.type === "run") {
      const started = performance.now();
      const results = db.exec(data.sql);
      scope.postMessage({ type: "result", id: data.id, results: results.map((result) => ({ columns: result.columns, rows: result.values.slice(0, 500) })), schema: schema(), elapsedMs: Math.round(performance.now() - started), truncated: results.some((result) => result.values.length > 500) });
    } else if (data.type === "preview") {
      const columns = db.exec(`PRAGMA table_info(${quote(data.table)})`)[0]?.values ?? [];
      const sample = db.exec(`SELECT * FROM ${quote(data.table)} LIMIT 8`)[0];
      scope.postMessage({ type: "preview", id: data.id, table: data.table, columns: columns.map((row) => ({ name: row[1], type: row[2] })), rows: sample?.values ?? [], headers: sample?.columns ?? [] });
    }
  } catch (error) {
    scope.postMessage({ type: data.type === "run" || data.type === "preview" ? "error" : "init_error", id: "id" in data ? data.id : undefined, message: error instanceof Error ? error.message : "SQL operation failed." });
  }
};
