"use client";

import { useEffect, useMemo, useState } from "react";
import { LoadingState } from "@/components/loading-state";
import { ThemeToggle } from "@/components/theme-toggle";
import { LearnNavLink } from "@/components/learn-nav-link";
import { MobileNavigation } from "@/components/mobile-navigation";
import { AccountActions } from "@/features/account/account-actions";
import { useAuth } from "@/features/account/auth-context";
import { estimateDifficulty, topicSlug } from "@/features/problems/question-metadata";
import { GUEST_PROGRESS_SCOPE, loadQuestionProgress, QUESTION_PROGRESS_UPDATED, type ProgressScope, type QuestionProgress } from "@/features/progress/progress-store";
import { loadReferenceQuestionBank, type ReferenceQuestion } from "@/lib/content";

function shortDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(value));
}

export function ProgressDashboard() {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id;
  const activeScopeKey = userId ? `account:${userId}` : "guest";
  const [progressData, setProgressData] = useState<QuestionProgress[]>([]);
  const [progressDataScope, setProgressDataScope] = useState<string | null>(null);
  const progress = progressDataScope === activeScopeKey ? progressData : [];
  const [questions, setQuestions] = useState<ReferenceQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    const scope: ProgressScope = userId ? { type: "account", userId } : GUEST_PROGRESS_SCOPE;
    setLoading(true);
    setError(null);
    const refreshProgress = () => {
      void loadQuestionProgress(scope).then((records) => {
        if (active) { setProgressData(records); setProgressDataScope(activeScopeKey); }
      }).catch(() => {
        if (active) { setProgressData([]); setProgressDataScope(activeScopeKey); }
      });
    };
    void Promise.all([loadQuestionProgress(scope), loadReferenceQuestionBank()]).then(([records, bank]) => {
      if (!active) return;
      setProgressData(records);
      setProgressDataScope(activeScopeKey);
      setQuestions(bank.questions);
      setLoading(false);
    }).catch((cause: unknown) => {
      if (!active) return;
      setError(cause instanceof Error ? cause.message : "Unable to load progress from this browser.");
      setProgressData([]);
      setProgressDataScope(activeScopeKey);
      setLoading(false);
    });
    window.addEventListener(QUESTION_PROGRESS_UPDATED, refreshProgress);
    return () => { active = false; window.removeEventListener(QUESTION_PROGRESS_UPDATED, refreshProgress); };
  }, [authLoading, activeScopeKey, userId]);

  const solvedIds = useMemo(() => new Set(progress.filter((record) => record.solved).map((record) => record.questionId)), [progress]);
  const attemptedCount = progress.length;
  const solvedCount = solvedIds.size;
  const attempts = progress.reduce((sum, record) => sum + record.attemptCount, 0);
  const topicStats = useMemo(() => {
    const totals = new Map<string, { total: number; attempted: number; solved: number }>();
    questions.forEach((question) => {
      const stat = totals.get(question.topic) ?? { total: 0, attempted: 0, solved: 0 };
      stat.total += 1;
      const record = progress.find((item) => item.questionId === question.id);
      if (record?.attempted) stat.attempted += 1;
      if (record?.solved) stat.solved += 1;
      totals.set(question.topic, stat);
    });
    return [...totals.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [questions, progress]);
  const difficultyStats = useMemo(() => {
    const result = new Map<string, { total: number; solved: number }>([
      ["Easy", { total: 0, solved: 0 }], ["Medium", { total: 0, solved: 0 }], ["Hard", { total: 0, solved: 0 }],
    ]);
    questions.forEach((question) => {
      const level = estimateDifficulty(question);
      const stat = result.get(level)!;
      stat.total += 1;
      if (solvedIds.has(question.id)) stat.solved += 1;
    });
    return [...result.entries()];
  }, [questions, solvedIds]);
  const recent = useMemo(
    () => [...progress].sort((a, b) => b.lastAttemptAt.localeCompare(a.lastAttemptAt)).slice(0, 8),
    [progress],
  );

  return (
    <main className="page-shell progress-page">
      <nav className="topbar" aria-label="Main navigation">
        <a className="brand" href="/" aria-label="Querio home"><span className="brand-mark" aria-hidden="true">q</span><span>querio</span></a>
        <div className="topbar-actions"><a className="nav-note" href="/practice">Practice questions</a><LearnNavLink /><AccountActions /><ThemeToggle /></div><MobileNavigation />
      </nav>
      <header className="progress-heading">
        <div>
          <p className="eyebrow">{user ? "Your account progress" : "Your learning, on this device"}</p>
          <h1>Progress dashboard.</h1>
          <p>{user
            ? "Your practice history syncs to your account when you’re online. This browser keeps a copy for offline use. SQL text and query results are never stored here."
            : "Practice activity is saved in this browser. Sign in to sync it across devices, and choose whether to add this history to your account. SQL text and query results are never stored here."}</p>
        </div>
        <a className="primary-link" href="/practice">Continue practicing <span aria-hidden="true">↗</span></a>
      </header>
      {loading ? <LoadingState description={user ? "Reading your account’s practice history." : "Reading this browser’s practice history."} title="Gathering your progress" variant="panel" /> : error ? (
        <div className="catalogue-message catalogue-error" role="alert"><p>{error}</p><p>Your practice still works. Progress is unavailable in this browser session.</p></div>
      ) : (
        <>
          <section className="progress-stats" aria-label="Progress summary">
            <article className="progress-stat-card"><span>Questions attempted</span><strong>{attemptedCount}<small> / {questions.length}</small></strong></article>
            <article className="progress-stat-card"><span>Questions solved</span><strong>{solvedCount}<small> / {questions.length}</small></strong></article>
            <article className="progress-stat-card"><span>Total submissions</span><strong>{attempts}</strong></article>
            <article className="progress-stat-card"><span>Completion</span><strong>{questions.length ? Math.round((solvedCount / questions.length) * 100) : 0}<small>%</small></strong></article>
          </section>

          <section className="progress-breakdowns" aria-label="Progress breakdowns">
            <article className="progress-panel">
              <div className="progress-panel-heading"><h2>By topic</h2><span>Question activity and completion</span></div>
              <div className="progress-topic-list">
                <table className="progress-topic-table">
                  <thead><tr><th scope="col">Topic</th><th scope="col">Completion</th><th scope="col">Attempted</th><th scope="col">Solved</th><th scope="col">Total</th></tr></thead>
                  <tbody>
                    {topicStats.map(([topic, stat]) => {
                      const completion = stat.total ? Math.round((stat.solved / stat.total) * 100) : 0;
                      return <tr key={topic}>
                        <th scope="row"><a href={`/practice/topic/${encodeURIComponent(topicSlug(topic))}`}>{topic}</a></th>
                        <td><div className="progress-topic-completion"><div className="progress-topic-bar" role="img" aria-label={`${completion}% complete`}><i style={{ width: `${completion}%` }} /></div><span>{completion}%</span></div></td>
                        <td>{stat.attempted}</td>
                        <td className="progress-topic-solved">{stat.solved}</td>
                        <td className="progress-topic-total">{stat.total}</td>
                      </tr>;
                    })}
                  </tbody>
                </table>
              </div>
            </article>
            <article className="progress-panel">
              <div className="progress-panel-heading"><h2>By difficulty</h2><span>Estimated level</span></div>
              <div className="progress-difficulty-list">
                {difficultyStats.map(([level, stat]) => (
                  <div className="progress-difficulty-row" key={level}><span className={`difficulty-badge difficulty-${level.toLocaleLowerCase()}`}>{level}</span><div className="progress-topic-bar"><i style={{ width: `${stat.total ? (stat.solved / stat.total) * 100 : 0}%` }} /></div><small>{stat.solved} / {stat.total} solved</small></div>
                ))}
                <p className="progress-note">Difficulty is estimated from the reference SQL, not provided by the source.</p>
              </div>
            </article>
          </section>

          <section className="progress-panel progress-recent">
            <div className="progress-panel-heading"><h2>Recent activity</h2><span>Latest attempts in this browser</span></div>
            {recent.length ? <div className="progress-recent-list">
              {recent.map((record) => (
                <a className="progress-recent-row" href={`/practice/topic/${encodeURIComponent(topicSlug(record.topic))}?question=${encodeURIComponent(record.questionId)}`} key={record.questionId}>
                  <span className={`progress-status ${record.solved ? "solved" : "attempted"}`} aria-label={record.solved ? "Solved" : "Attempted"}>{record.solved ? "✓" : "↻"}</span>
                  <span className="progress-recent-title">{record.title}<small>{record.topic}</small></span>
                  <span className="progress-attempt-count">{record.attemptCount} {record.attemptCount === 1 ? "attempt" : "attempts"}</span>
                  <time dateTime={record.lastAttemptAt}>{shortDate(record.lastAttemptAt)}</time>
                  <span className="progress-list-arrow" aria-hidden="true">↗</span>
                </a>
              ))}
            </div> : <div className="progress-empty"><span aria-hidden="true">✳</span><h3>Your practice history starts here.</h3><p>{user ? "Run or check a query on a question to add progress to your account." : "Run or check a query on a question to save progress in this browser."}</p><a href="/practice">Browse questions</a></div>}
          </section>
        </>
      )}
      <footer><a className="footer-brand" href="/">querio<span>.</span></a><span>Local to this browser. Never synced automatically.</span><a href="/" className="back-top">Home ↑</a></footer>
    </main>
  );
}
