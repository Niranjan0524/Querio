"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/features/account/auth-context";
import { GUEST_PROGRESS_SCOPE, loadQuestionBookmarks, QUESTION_BOOKMARK_UPDATED, setQuestionBookmark, type ProgressScope, type QuestionBookmark } from "@/features/progress/progress-store";

export function useQuestionBookmarks() {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id;
  const scope = useMemo<ProgressScope | null>(() => authLoading ? null : userId ? { type: "account", userId } : GUEST_PROGRESS_SCOPE, [authLoading, userId]);
  const scopeKey = scope?.type === "account" ? `account:${scope.userId}` : scope ? "guest" : null;
  const [records, setRecords] = useState<QuestionBookmark[]>([]);
  const [recordsScope, setRecordsScope] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!scope || !scopeKey) { setRecords([]); setRecordsScope(null); return; }
    let active = true;
    const refresh = () => {
      void loadQuestionBookmarks(scope).then((saved) => {
        if (active) { setRecords(saved); setRecordsScope(scopeKey); setError(null); }
      }).catch(() => {
        if (active) { setRecords([]); setRecordsScope(scopeKey); setError("Saved questions are unavailable in this browser."); }
      });
    };
    refresh();
    window.addEventListener(QUESTION_BOOKMARK_UPDATED, refresh);
    return () => { active = false; window.removeEventListener(QUESTION_BOOKMARK_UPDATED, refresh); };
  }, [scope, scopeKey]);

  const toggle = useCallback(async (question: { id: string; title: string; topic: string }) => {
    if (!scope || !scopeKey) return;
    const current = records.find((record) => record.questionId === question.id);
    const bookmarked = !current;
    setRecords((existing) => bookmarked
      ? [{ questionId: question.id, title: question.title, topic: question.topic, createdAt: new Date().toISOString() }, ...existing.filter((record) => record.questionId !== question.id)]
      : existing.filter((record) => record.questionId !== question.id));
    setRecordsScope(scopeKey);
    setError(null);
    try { await setQuestionBookmark({ questionId: question.id, title: question.title, topic: question.topic }, bookmarked, scope); }
    catch {
      setRecords((existing) => current
        ? [current, ...existing.filter((record) => record.questionId !== question.id)]
        : existing.filter((record) => record.questionId !== question.id));
      setError("Could not update saved questions. Try again.");
    }
  }, [records, scope, scopeKey]);

  const activeRecords = recordsScope === scopeKey ? records : [];
  const bookmarkedIds = useMemo(() => new Set(activeRecords.map((record) => record.questionId)), [activeRecords]);
  return { bookmarks: activeRecords, bookmarkedIds, toggle, error };
}
