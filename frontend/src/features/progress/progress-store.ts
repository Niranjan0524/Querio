import type { ReferenceQuestion } from "@/lib/content";

const DATABASE_NAME = "querio-browser-progress";
const DATABASE_VERSION = 4;
const LEGACY_PROGRESS_STORE = "question-progress";
const PROGRESS_STORE = "scoped-question-progress";
const ATTEMPT_STORE = "question-attempt-outbox";
const BOOKMARK_STORE = "question-bookmarks";
const BOOKMARK_OUTBOX_STORE = "question-bookmark-outbox";
const ACTIVITY_STORE = "daily-activity";
export const QUESTION_PROGRESS_UPDATED = "querio-question-progress-updated";
export const QUESTION_ATTEMPT_RECORDED = "querio-question-attempt-recorded";
export const QUESTION_BOOKMARK_UPDATED = "querio-question-bookmark-updated";
export const QUESTION_BOOKMARK_SYNC_REQUESTED = "querio-question-bookmark-sync-requested";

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
  activityDate: string;
}

export interface ActivityDay {
  dateKey: string;
  attemptCount: number;
  solvedCount: number;
}

export interface QuestionBookmark { questionId: string; title: string; topic: string; createdAt: string }
export interface PendingQuestionBookmark extends QuestionBookmark { scopeKey: string; bookmarked: boolean; changeId: string }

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
      if (!database.objectStoreNames.contains(BOOKMARK_STORE)) {
        const bookmarks = database.createObjectStore(BOOKMARK_STORE, { keyPath: ["scopeKey", "questionId"] });
        bookmarks.createIndex("scopeKey", "scopeKey");
      }
      if (!database.objectStoreNames.contains(BOOKMARK_OUTBOX_STORE)) {
        const changes = database.createObjectStore(BOOKMARK_OUTBOX_STORE, { keyPath: ["scopeKey", "questionId"] });
        changes.createIndex("scopeKey", "scopeKey");
      }
      if (!database.objectStoreNames.contains(ACTIVITY_STORE)) {
        const activity = database.createObjectStore(ACTIVITY_STORE, { keyPath: ["scopeKey", "dateKey"] });
        activity.createIndex("scopeKey", "scopeKey");
        if (database.objectStoreNames.contains(ATTEMPT_STORE)) {
          const cursorRequest = transaction?.objectStore(ATTEMPT_STORE).openCursor();
          if (cursorRequest) cursorRequest.onsuccess = () => {
            const cursor = cursorRequest.result;
            if (!cursor) return;
            const attempt = cursor.value as PendingQuestionAttempt;
            const dateKey = attempt.activityDate || localDateKey(new Date(attempt.attemptedAt));
            const key = [attempt.scopeKey, dateKey];
            const dailyRequest = activity.get(key) as IDBRequest<(ActivityDay & { scopeKey: string }) | undefined>;
            dailyRequest.onsuccess = () => {
              const previous = dailyRequest.result;
              activity.put({ scopeKey: attempt.scopeKey, dateKey, attemptCount: (previous?.attemptCount ?? 0) + 1, solvedCount: (previous?.solvedCount ?? 0) + Number(attempt.solved) });
              cursor.continue();
            };
          };
        }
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

export async function loadActivityDays(scope: ProgressScope = GUEST_PROGRESS_SCOPE): Promise<ActivityDay[]> {
  const database = await openDatabase();
  try {
    const records = await transactionResult(database, [ACTIVITY_STORE], "readonly", (transaction) =>
      transaction.objectStore(ACTIVITY_STORE).index("scopeKey").getAll(progressScopeKey(scope)) as IDBRequest<Array<ActivityDay & { scopeKey: string }>>,
    );
    return records.map(({ scopeKey: _scopeKey, ...record }) => record).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  } finally { database.close(); }
}

export async function replaceActivityDays(records: ActivityDay[], scope: ProgressScope): Promise<void> {
  const database = await openDatabase();
  const scopeKey = progressScopeKey(scope);
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction([ACTIVITY_STORE], "readwrite");
      const store = transaction.objectStore(ACTIVITY_STORE);
      const cursorRequest = store.index("scopeKey").openCursor(IDBKeyRange.only(scopeKey));
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (cursor) { cursor.delete(); cursor.continue(); return; }
        records.forEach((record) => store.put({ ...record, scopeKey }));
      };
      transaction.oncomplete = () => {
        window.dispatchEvent(new Event(QUESTION_PROGRESS_UPDATED));
        resolve();
      };
      transaction.onerror = () => reject(transaction.error ?? new Error("Unable to refresh streak activity."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Unable to refresh streak activity."));
    });
  } finally { database.close(); }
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

export async function loadQuestionBookmarks(scope: ProgressScope = GUEST_PROGRESS_SCOPE): Promise<QuestionBookmark[]> {
  const database = await openDatabase();
  try {
    const records = await transactionResult(database, [BOOKMARK_STORE], "readonly", (transaction) =>
      transaction.objectStore(BOOKMARK_STORE).index("scopeKey").getAll(progressScopeKey(scope)) as IDBRequest<Array<QuestionBookmark & { scopeKey: string }>>,
    );
    return records.map(({ scopeKey: _scopeKey, ...record }) => record);
  } finally { database.close(); }
}

export async function loadPendingQuestionBookmarks(scope: ProgressScope): Promise<PendingQuestionBookmark[]> {
  const database = await openDatabase();
  try {
    return await transactionResult(database, [BOOKMARK_OUTBOX_STORE], "readonly", (transaction) =>
      transaction.objectStore(BOOKMARK_OUTBOX_STORE).index("scopeKey").getAll(progressScopeKey(scope)) as IDBRequest<PendingQuestionBookmark[]>,
    );
  } finally { database.close(); }
}

export async function replaceQuestionBookmarks(records: QuestionBookmark[], scope: ProgressScope): Promise<void> {
  const database = await openDatabase();
  const scopeKey = progressScopeKey(scope);
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction([BOOKMARK_STORE], "readwrite");
      const store = transaction.objectStore(BOOKMARK_STORE);
      const cursorRequest = store.index("scopeKey").openCursor(IDBKeyRange.only(scopeKey));
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (cursor) { cursor.delete(); cursor.continue(); return; }
        records.forEach((record) => store.put({ ...record, scopeKey }));
      };
      transaction.oncomplete = () => {
        window.dispatchEvent(new Event(QUESTION_BOOKMARK_UPDATED));
        resolve();
      };
      transaction.onerror = () => reject(transaction.error ?? new Error("Unable to refresh saved questions."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Unable to refresh saved questions."));
    });
  } finally { database.close(); }
}

export async function setQuestionBookmark(question: Omit<QuestionBookmark, "createdAt">, bookmarked: boolean, scope: ProgressScope = GUEST_PROGRESS_SCOPE): Promise<void> {
  const database = await openDatabase();
  const scopeKey = progressScopeKey(scope);
  const key = [scopeKey, question.questionId];
  try {
    await new Promise<void>((resolve, reject) => {
      const stores = scope.type === "account" ? [BOOKMARK_STORE, BOOKMARK_OUTBOX_STORE] : [BOOKMARK_STORE];
      const transaction = database.transaction(stores, "readwrite");
      const store = transaction.objectStore(BOOKMARK_STORE);
      const request = store.get(key) as IDBRequest<(QuestionBookmark & { scopeKey: string }) | undefined>;
      request.onsuccess = () => {
        const current = request.result;
        const createdAt = current?.createdAt ?? new Date().toISOString();
        if (bookmarked) store.put({ ...question, scopeKey, createdAt });
        else store.delete(key);
        if (scope.type === "account") transaction.objectStore(BOOKMARK_OUTBOX_STORE).put({
          ...question,
          scopeKey,
          createdAt,
          bookmarked,
          changeId: crypto.randomUUID(),
        } satisfies PendingQuestionBookmark);
      };
      request.onerror = () => transaction.abort();
      transaction.oncomplete = () => {
        window.dispatchEvent(new Event(QUESTION_BOOKMARK_UPDATED));
        if (scope.type === "account") window.dispatchEvent(new Event(QUESTION_BOOKMARK_SYNC_REQUESTED));
        resolve();
      };
      transaction.onerror = () => reject(transaction.error ?? new Error("Unable to save bookmark."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Unable to save bookmark."));
    });
  } finally { database.close(); }
}

export async function removeSyncedQuestionBookmarkChanges(scope: ProgressScope, changes: Array<Pick<PendingQuestionBookmark, "questionId" | "changeId">>): Promise<void> {
  if (!changes.length) return;
  const database = await openDatabase();
  const scopeKey = progressScopeKey(scope);
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction([BOOKMARK_OUTBOX_STORE], "readwrite");
      const store = transaction.objectStore(BOOKMARK_OUTBOX_STORE);
      changes.forEach(({ questionId, changeId }) => {
        const request = store.get([scopeKey, questionId]) as IDBRequest<PendingQuestionBookmark | undefined>;
        request.onsuccess = () => { if (request.result?.changeId === changeId) store.delete([scopeKey, questionId]); };
      });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Unable to update saved question sync state."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Unable to update saved question sync state."));
    });
  } finally { database.close(); }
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
  const activityDate = localDateKey(new Date(now));
  const attempt: PendingQuestionAttempt = {
    attemptId: crypto.randomUUID(),
    scopeKey,
    questionId: question.id,
    title: question.title,
    topic: question.topic,
    solved,
    attemptedAt: now,
    activityDate,
  };
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction([PROGRESS_STORE, ATTEMPT_STORE, ACTIVITY_STORE], "readwrite");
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
      const activityStore = transaction.objectStore(ACTIVITY_STORE);
      const dailyRequest = activityStore.get([scopeKey, activityDate]) as IDBRequest<(ActivityDay & { scopeKey: string }) | undefined>;
      dailyRequest.onsuccess = () => {
        const daily = dailyRequest.result;
        activityStore.put({ scopeKey, dateKey: activityDate, attemptCount: (daily?.attemptCount ?? 0) + 1, solvedCount: (daily?.solvedCount ?? 0) + Number(solved) });
      };
      dailyRequest.onerror = () => transaction.abort();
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

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
