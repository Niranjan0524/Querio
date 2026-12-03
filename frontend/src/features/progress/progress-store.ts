import type { ReferenceQuestion } from "@/lib/content";

const DATABASE_NAME = "querio-browser-progress";
const DATABASE_VERSION = 2;
const LEGACY_PROGRESS_STORE = "question-progress";
const PROGRESS_STORE = "scoped-question-progress";
const ATTEMPT_STORE = "question-attempt-outbox";
export const QUESTION_PROGRESS_UPDATED = "querio-question-progress-updated";
export const QUESTION_ATTEMPT_RECORDED = "querio-question-attempt-recorded";

export type ProgressScope = { type: "guest" } | { type: "account"; userId: string };

export interface QuestionProgress {
  questionId: string;
  title: string;
  topic: string;
  attempted: boolean;
  solved: boolean;
  attemptCount: number;
  firstAttemptAt: string;
  lastAttemptAt: string;
  solvedAt: string | null;
}

export interface PendingQuestionAttempt {
  attemptId: string;
  scopeKey: string;
  questionId: string;
  title: string;
  topic: string;
  solved: boolean;
  attemptedAt: string;
}

export const GUEST_PROGRESS_SCOPE: ProgressScope = { type: "guest" };

export function progressScopeKey(scope: ProgressScope): string {
  return scope.type === "guest" ? "guest" : `account:${scope.userId}`;
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof window === "undefined" || !window.indexedDB) {
    return Promise.reject(new Error("This browser does not support local progress storage."));
  }

  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      const transaction = request.transaction;
      if (!database.objectStoreNames.contains(PROGRESS_STORE)) {
        const progress = database.createObjectStore(PROGRESS_STORE, { keyPath: ["scopeKey", "questionId"] });
        progress.createIndex("scopeKey", "scopeKey");
      }
      if (!database.objectStoreNames.contains(ATTEMPT_STORE)) {
        const attempts = database.createObjectStore(ATTEMPT_STORE, { keyPath: "attemptId" });
        attempts.createIndex("scopeKey", "scopeKey");
      }
      if (database.objectStoreNames.contains(LEGACY_PROGRESS_STORE) && transaction) {
        const legacy = transaction.objectStore(LEGACY_PROGRESS_STORE);
        const scoped = transaction.objectStore(PROGRESS_STORE);
        const cursorRequest = legacy.openCursor();
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor) {
            database.deleteObjectStore(LEGACY_PROGRESS_STORE);
            return;
          }
          scoped.put({ ...cursor.value, scopeKey: "guest" });
          cursor.continue();
        };
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Unable to open local progress storage."));
    request.onblocked = () => reject(new Error("Local progress storage is blocked by another tab."));
  });
}

function transactionResult<T>(database: IDBDatabase, storeNames: string[], mode: IDBTransactionMode, run: (transaction: IDBTransaction) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeNames, mode);
    const request = run(transaction);
    let result: T | undefined;
    request.onsuccess = () => { result = request.result; };
    request.onerror = () => reject(request.error ?? new Error("Unable to access local progress."));
    transaction.oncomplete = () => resolve(result as T);
    transaction.onerror = () => reject(transaction.error ?? new Error("Unable to access local progress."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Unable to access local progress."));
  });
}

export async function loadQuestionProgress(scope: ProgressScope = GUEST_PROGRESS_SCOPE): Promise<QuestionProgress[]> {
  const database = await openDatabase();
  try {
    return await transactionResult(database, [PROGRESS_STORE], "readonly", (transaction) =>
      transaction.objectStore(PROGRESS_STORE).index("scopeKey").getAll(progressScopeKey(scope)) as IDBRequest<QuestionProgress[]>,
    );
  } finally {
    database.close();
  }
}

export async function loadPendingQuestionAttempts(scope: ProgressScope): Promise<PendingQuestionAttempt[]> {
  const database = await openDatabase();
  try {
    return await transactionResult(database, [ATTEMPT_STORE], "readonly", (transaction) =>
      transaction.objectStore(ATTEMPT_STORE).index("scopeKey").getAll(progressScopeKey(scope)) as IDBRequest<PendingQuestionAttempt[]>,
    );
  } finally {
    database.close();
  }
}

export async function replaceQuestionProgress(records: QuestionProgress[], scope: ProgressScope): Promise<void> {
  const database = await openDatabase();
  const scopeKey = progressScopeKey(scope);
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction([PROGRESS_STORE], "readwrite");
      const store = transaction.objectStore(PROGRESS_STORE);
      const cursorRequest = store.index("scopeKey").openCursor(IDBKeyRange.only(scopeKey));
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
          return;
        }
        records.forEach((record) => store.put({ ...record, scopeKey }));
      };
      transaction.oncomplete = () => {
        window.dispatchEvent(new Event(QUESTION_PROGRESS_UPDATED));
        resolve();
      };
      transaction.onerror = () => reject(transaction.error ?? new Error("Unable to refresh local progress."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Unable to refresh local progress."));
    });
  } finally {
    database.close();
  }
}

export async function removeSyncedQuestionAttempts(attemptIds: string[]): Promise<void> {
  if (attemptIds.length === 0) return;
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction([ATTEMPT_STORE], "readwrite");
      const store = transaction.objectStore(ATTEMPT_STORE);
      attemptIds.forEach((attemptId) => store.delete(attemptId));
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Unable to update local progress sync state."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Unable to update local progress sync state."));
    });
  } finally {
    database.close();
  }
}

export async function recordQuestionAttempt(
  question: ReferenceQuestion,
  solved = false,
  scope: ProgressScope = GUEST_PROGRESS_SCOPE,
): Promise<void> {
  const database = await openDatabase();
  const scopeKey = progressScopeKey(scope);
  const now = new Date().toISOString();
  const attempt: PendingQuestionAttempt = {
    attemptId: crypto.randomUUID(),
    scopeKey,
    questionId: question.id,
    title: question.title,
    topic: question.topic,
    solved,
    attemptedAt: now,
  };
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction([PROGRESS_STORE, ATTEMPT_STORE], "readwrite");
      const store = transaction.objectStore(PROGRESS_STORE);
      const request = store.get([scopeKey, question.id]) as IDBRequest<(QuestionProgress & { scopeKey: string }) | undefined>;
      request.onsuccess = () => {
        const previous = request.result;
        const next: QuestionProgress & { scopeKey: string } = {
          scopeKey,
          questionId: question.id,
          title: question.title,
          topic: question.topic,
          attempted: true,
          solved: Boolean(previous?.solved || solved),
          attemptCount: (previous?.attemptCount ?? 0) + 1,
          firstAttemptAt: previous?.firstAttemptAt ?? now,
          lastAttemptAt: now,
          solvedAt: previous?.solvedAt ?? (solved ? now : null),
        };
        store.put(next);
        transaction.objectStore(ATTEMPT_STORE).put(attempt);
      };
      request.onerror = () => transaction.abort();
      transaction.oncomplete = () => {
        window.dispatchEvent(new Event(QUESTION_PROGRESS_UPDATED));
        window.dispatchEvent(new Event(QUESTION_ATTEMPT_RECORDED));
        resolve();
      };
      transaction.onerror = () => reject(transaction.error ?? new Error("Unable to save local progress."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Unable to save local progress."));
    });
  } finally {
    database.close();
  }
}
