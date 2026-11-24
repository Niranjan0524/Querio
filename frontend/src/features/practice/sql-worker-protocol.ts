export interface InitializeWorkerRequest {
  type: "initialize";
  databaseUrl: string;
  wasmUrl: string;
}

export interface ExecuteQueryRequest {
  type: "execute";
  requestId: number;
  sql: string;
}

export type SqlWorkerRequest = InitializeWorkerRequest | ExecuteQueryRequest;

export interface QueryResultMessage {
  type: "query_result";
  requestId: number;
  columns: string[];
  rows: Array<Array<string | number | null>>;
  truncated: boolean;
  elapsedMs: number;
}

export type SqlWorkerResponse =
  | { type: "ready"; tableCount: number }
  | { type: "initialization_error"; message: string }
  | QueryResultMessage
  | { type: "query_error"; requestId: number; message: string; elapsedMs: number };
