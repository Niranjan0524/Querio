"use client";

import { useCallback, useEffect, useState } from "react";
import { accountRequest, useAuth } from "@/features/account/auth-context";
import {
  GUEST_PROGRESS_SCOPE,
  loadQuestionProgress,
  replaceQuestionProgress,
  type QuestionProgress,
} from "@/features/progress/progress-store";

interface AccountProgressResponse {
  progress: QuestionProgress[];
  importDecision: "imported" | "kept_separate" | null;
}

interface PendingImport {
  userId: string;
  records: QuestionProgress[];
}

export function ProgressImportPrompt() {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id;
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setPending(null);
    setError(null);
    if (authLoading || !userId) return () => { active = false; };

    const checkImportEligibility = () => {
      void Promise.all([
        loadQuestionProgress(GUEST_PROGRESS_SCOPE),
        accountRequest<AccountProgressResponse>("/api/v1/progress", undefined, userId),
      ]).then(([guestProgress, accountProgress]) => {
        if (!active) return;
        if (accountProgress.importDecision || guestProgress.length === 0) setPending(null);
        else setPending({ userId, records: guestProgress });
      }).catch(() => {
        // A temporary API or storage failure should not interrupt signing in.
      });
    };
    checkImportEligibility();
    window.addEventListener("online", checkImportEligibility);
    window.addEventListener("focus", checkImportEligibility);

    return () => {
      active = false;
      window.removeEventListener("online", checkImportEligibility);
      window.removeEventListener("focus", checkImportEligibility);
    };
  }, [authLoading, userId]);

  const decide = useCallback(async (decision: "imported" | "kept_separate") => {
    if (!pending || pending.userId !== userId || busy) return;
    setBusy(true);
    setError(null);
    try {
      const guestProgress = decision === "imported"
        ? await loadQuestionProgress(GUEST_PROGRESS_SCOPE)
        : [];
      await accountRequest<{ decision: string }>("/api/v1/progress/import", {
        decision,
        progress: guestProgress,
      }, pending.userId);
      if (decision === "imported") {
        const response = await accountRequest<AccountProgressResponse>("/api/v1/progress", undefined, pending.userId);
        await replaceQuestionProgress(response.progress, { type: "account", userId: pending.userId });
      }
      setPending(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save this choice. Please try again.");
    } finally {
      setBusy(false);
    }
  }, [busy, pending, userId]);

  if (!pending || pending.userId !== userId) return null;

  const solvedCount = pending.records.filter((record) => record.solved).length;
  const submissionCount = pending.records.reduce((total, record) => total + record.attemptCount, 0);

  return <div className="progress-import-backdrop">
    <section aria-labelledby="progress-import-title" aria-modal="true" className="progress-import-dialog" role="dialog">
      <span aria-hidden="true" className="progress-import-mark">↗</span>
      <p className="eyebrow">Your practice history</p>
      <h2 id="progress-import-title">Bring your progress to your account?</h2>
      <p className="progress-import-copy">This browser has tried {pending.records.length} {pending.records.length === 1 ? "question" : "questions"}, solved {solvedCount}, across {submissionCount} submissions. Import it so it follows you when you sign in elsewhere.</p>
      <p className="progress-import-note">Your browser history stays here either way. You can keep it separate from this account.</p>
      {error && <p className="progress-import-error" role="alert">{error}</p>}
      <div className="progress-import-actions">
        <button className="account-link" disabled={busy} onClick={() => void decide("kept_separate")} type="button">{busy ? "Saving…" : "Keep separate"}</button>
        <button className="primary-link" disabled={busy} onClick={() => void decide("imported")} type="button">{busy ? "Importing…" : "Import progress"}</button>
      </div>
    </section>
  </div>;
}
