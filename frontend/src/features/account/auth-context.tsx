"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { loadPendingQuestionAttempts, loadPendingQuestionBookmarks, QUESTION_ATTEMPT_RECORDED, QUESTION_BOOKMARK_SYNC_REQUESTED, removeSyncedQuestionAttempts, removeSyncedQuestionBookmarkChanges, replaceQuestionProgress, replaceActivityDays, replaceQuestionBookmarks, type ActivityDay, type QuestionBookmark, type QuestionProgress, type ProgressScope } from "@/features/progress/progress-store";

export interface AccountUser { id: string; email: string; display_name: string; role: string; created_at: string }
interface AuthContextValue { user: AccountUser | null; loading: boolean; refresh: () => Promise<AccountUser | null>; logout: () => Promise<void> }
const AuthContext = createContext<AuthContextValue | null>(null);
const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080").replace(/\/$/, "");

export async function accountRequest<T>(path: string, body?: unknown, expectedUserId?: string): Promise<T> {
  let response: Response;
  try {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (expectedUserId) headers["X-Querio-Expected-User"] = expectedUserId;
    response = await fetch(`${API_BASE}${path}`, { method: body === undefined ? "GET" : "POST", credentials: "include", headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new Error("Could not connect to the account service. Check that the API is running and try again.");
  }
  const payload = await response.json().catch(() => ({})) as { message?: string; user?: T };
  if (!response.ok) throw new Error(payload.message || "The request could not be completed.");
  return (payload.user ?? payload) as T;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AccountUser | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try { const current = await accountRequest<AccountUser>("/api/v1/users/me"); setUser(current); return current; }
    catch { if (typeof navigator === "undefined" || navigator.onLine) setUser(null); return null; }
    finally { setLoading(false); }
  }, []);
  const syncProgress = useCallback(async (userId: string) => {
    const scope: ProgressScope = { type: "account", userId };
    try {
      const pending = await loadPendingQuestionAttempts(scope);
      for (let offset = 0; offset < pending.length; offset += 250) {
        const batch = pending.slice(offset, offset + 250);
        await accountRequest<void>("/api/v1/progress/attempts", {
          attempts: batch.map(({ scopeKey: _scopeKey, ...attempt }) => attempt),
        }, userId);
        await removeSyncedQuestionAttempts(batch.map((attempt) => attempt.attemptId));
      }
      const response = await accountRequest<{ progress: QuestionProgress[]; activityDays?: ActivityDay[] }>("/api/v1/progress", undefined, userId);
      await replaceQuestionProgress(response.progress, scope);
      await replaceActivityDays(response.activityDays ?? [], scope);
    } catch {
      // Keep the account-scoped local cache and queued attempts available while offline.
    }
  }, []);
  const syncBookmarks = useCallback(async (userId: string) => {
    const scope: ProgressScope = { type: "account", userId };
    try {
      const pending = await loadPendingQuestionBookmarks(scope);
      for (const bookmark of pending) {
        const { scopeKey: _scopeKey, createdAt: _createdAt, changeId: _changeId, ...change } = bookmark;
        await accountRequest<void>("/api/v1/bookmarks", change, userId);
        await removeSyncedQuestionBookmarkChanges(scope, [bookmark]);
      }
      const response = await accountRequest<{ bookmarks: QuestionBookmark[] }>("/api/v1/bookmarks", undefined, userId);
      await replaceQuestionBookmarks(response.bookmarks, scope);
    } catch {
      // Keep account-scoped bookmarks and pending changes available while offline.
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const userId = user?.id;
  useEffect(() => {
    if (loading || !userId) return;
    let active = true;
    let syncing = false;
    let rerun = false;
    const sync = async () => {
      if (!active) return;
      if (syncing) { rerun = true; return; }
      syncing = true;
      do {
        rerun = false;
        await syncProgress(userId);
        await syncBookmarks(userId);
      } while (active && rerun);
      syncing = false;
    };
    const refreshAndSync = async () => {
      const current = await refresh();
      if (current) { await syncProgress(current.id); await syncBookmarks(current.id); }
    };
    void sync();
    window.addEventListener("online", sync);
    window.addEventListener("focus", refreshAndSync);
    window.addEventListener(QUESTION_ATTEMPT_RECORDED, sync);
    window.addEventListener(QUESTION_BOOKMARK_SYNC_REQUESTED, sync);
    return () => {
      active = false;
      window.removeEventListener("online", sync);
      window.removeEventListener("focus", refreshAndSync);
      window.removeEventListener(QUESTION_ATTEMPT_RECORDED, sync);
      window.removeEventListener(QUESTION_BOOKMARK_SYNC_REQUESTED, sync);
    };
  }, [loading, userId, syncProgress, syncBookmarks, refresh]);
  const logout = useCallback(async () => { await accountRequest<{ status: string }>("/api/v1/auth/logout", {}); setUser(null); }, []);
  const value = useMemo(() => ({ user, loading, refresh, logout }), [user, loading, refresh, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
