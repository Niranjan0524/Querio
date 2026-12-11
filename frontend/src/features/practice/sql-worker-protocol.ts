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

export interface LoadExpectedRequest {
  type: "load_expected";
  requestId: number;
  sql: string;
}

export interface CheckAnswerRequest {
  type: "check_answer";
  requestId: number;
  sql: string;
  referenceSql: string;
  evaluation: {
    require_row_order: boolean;
    tolerate_order_difference: boolean;
  };
}

export interface InspectTableRequest {
  type: "inspect_table";
  requestId: number;
  tableName: string;
}

export interface InspectTablesRequest {
  type: "inspect_tables";
  requestId: number;
  tableNames: string[];
}

export type SqlWorkerRequest = InitializeWorkerRequest | ExecuteQueryRequest | LoadExpectedRequest | CheckAnswerRequest | InspectTableRequest | InspectTablesRequest;

export interface QueryResultData {
  columns: string[];
  rows: Array<Array<string | number | null>>;
  truncated: boolean;
  elapsedMs: number;
}

export interface TableSchemaColumn {
  name: string;
  type: string;
  notNull: boolean;
  primaryKey: boolean;
}

export type DatabaseSchema = Record<string, TableSchemaColumn[]>;

export interface TablePreviewMessage {
  type: "table_preview";
  requestId: number;
  tableName: string;
  schemaColumns: TableSchemaColumn[];
  sampleColumns: string[];
  sampleRows: Array<Array<string | number | null>>;
  truncated: boolean;
}

export interface InputTablePreview {
  tableName: string;
  sampleColumns: string[];
  sampleRows: Array<Array<string | number | null>>;
  truncated: boolean;
  error?: string;
}

export interface InputTablePreviewsMessage {
  type: "table_previews";
  requestId: number;
  previews: InputTablePreview[];
}

export interface QueryResultMessage {
  type: "query_result";
  requestId: number;
  columns: string[];
  rows: Array<Array<string | number | null>>;
  truncated: boolean;
  elapsedMs: number;
}

export interface ExpectedResultMessage {
  type: "expected_result";
  requestId: number;
  result: QueryResultData;
}

export interface ExpectedErrorMessage {
  type: "expected_error";
  requestId: number;
  message: string;
}

export interface AnswerCheckResultMessage {
  type: "answer_check_result";
  requestId: number;
  candidate: QueryResultData;
  correct: boolean;
  feedback: string;
  elapsedMs: number;
}

export interface AnswerCheckErrorMessage {
  type: "answer_check_error";
  requestId: number;
  candidate: QueryResultData | null;
  message: string;
  elapsedMs: number;
}

export type SqlWorkerResponse =
  | { type: "ready"; tableCount: number; schema: Record<string, string[]>; schemaDetails: DatabaseSchema; tableRowCounts: Record<string, number> }
  | { type: "initialization_error"; message: string }
  | QueryResultMessage
  | ExpectedResultMessage
  | ExpectedErrorMessage
  | AnswerCheckResultMessage
  | AnswerCheckErrorMessage
  | TablePreviewMessage
  | InputTablePreviewsMessage
  | { type: "table_error"; requestId: number; tableName: string; message: string }
  | { type: "query_error"; requestId: number; message: string; elapsedMs: number };
