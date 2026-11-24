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

export interface InspectTableRequest {
  type: "inspect_table";
  requestId: number;
  tableName: string;
}

export type SqlWorkerRequest = InitializeWorkerRequest | ExecuteQueryRequest | InspectTableRequest;

export interface TableSchemaColumn {
  name: string;
  type: string;
  notNull: boolean;
  primaryKey: boolean;
}

export interface TablePreviewMessage {
  type: "table_preview";
  requestId: number;
  tableName: string;
  schemaColumns: TableSchemaColumn[];
  sampleColumns: string[];
  sampleRows: Array<Array<string | number | null>>;
  truncated: boolean;
}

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
  | TablePreviewMessage
  | { type: "table_error"; requestId: number; tableName: string; message: string }
  | { type: "query_error"; requestId: number; message: string; elapsedMs: number };
