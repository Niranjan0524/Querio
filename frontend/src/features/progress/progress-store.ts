import type { ReferenceQuestion } from "@/lib/content";

const DATABASE_NAME = "querio-browser-progress";
const DATABASE_VERSION = 1;
const PROGRESS_STORE = "question-progress";
export const QUESTION_PROGRESS_UPDATED = "querio-question-progress-updated";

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

function openDatabase(): Promise<IDBDatabase> {
  if (typeof window === "undefined" || !window.indexedDB) {
    return Promise.reject(new Error("This browser does not support local progress storage."));
  }

  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(PROGRESS_STORE)) {
        database.createObjectStore(PROGRESS_STORE, { keyPath: "questionId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Unable to open local progress storage."));
    request.onblocked = () => reject(new Error("Local progress storage is blocked by another tab."));
  });
}

export async function loadQuestionProgress(): Promise<QuestionProgress[]> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(PROGRESS_STORE, "readonly");
      const request = transaction.objectStore(PROGRESS_STORE).getAll() as IDBRequest<QuestionProgress[]>;
      request.onsuccess = () => resolve(request.result ?? []);
      request.onerror = () => reject(request.error ?? new Error("Unable to read local progress."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Unable to read local progress."));
    });
  } finally {
    database.close();
  }
}

export async function recordQuestionAttempt(question: ReferenceQuestion, solved = false): Promise<void> {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(PROGRESS_STORE, "readwrite");
      const store = transaction.objectStore(PROGRESS_STORE);
      const request = store.get(question.id) as IDBRequest<QuestionProgress | undefined>;
      request.onsuccess = () => {
        const previous = request.result;
        const now = new Date().toISOString();
        const next: QuestionProgress = {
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
      };
      request.onerror = () => transaction.abort();
      transaction.oncomplete = () => {
        window.dispatchEvent(new Event(QUESTION_PROGRESS_UPDATED));
        resolve();
      };
      transaction.onerror = () => reject(transaction.error ?? new Error("Unable to save local progress."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Unable to save local progress."));
    });
  } finally {
    database.close();
  }
}
