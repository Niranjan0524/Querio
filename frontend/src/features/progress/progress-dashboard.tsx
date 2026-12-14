"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { LoadingState } from "@/components/loading-state";
import { CollapsibleSidebar, SidebarOpenButton } from "@/components/collapsible-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { FeedbackLauncher } from "@/components/feedback-launcher";
import { LearnNavLink } from "@/components/learn-nav-link";
import { MobileNavigation } from "@/components/mobile-navigation";
import { AccountActions, Brand } from "@/features/account/account-actions";
import { useAuth } from "@/features/account/auth-context";
import { QuestionBookmarkButton } from "@/features/bookmarks/question-bookmark-button";
import { useQuestionBookmarks } from "@/features/bookmarks/use-question-bookmarks";
import { estimateDifficulty, topicSlug } from "@/features/problems/question-metadata";
import { GUEST_PROGRESS_SCOPE, loadActivityDays, loadQuestionProgress, QUESTION_PROGRESS_UPDATED, type ActivityDay, type ProgressScope, type QuestionProgress } from "@/features/progress/progress-store";
import { StreakPanel } from "@/features/progress/streak-panel";
import { loadReferenceQuestionBank, type ReferenceQuestion } from "@/lib/content";

function shortDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(value));
}

export function ProgressDashboard() {
  const { user, loading: authLoading } = useAuth();
  const { bookmarks, toggle: toggleBookmark, error: bookmarkError } = useQuestionBookmarks();
  const userId = user?.id;
  const activeScopeKey = userId ? `account:${userId}` : "guest";
  const [progressData, setProgressData] = useState<QuestionProgress[]>([]);
  const [progressDataScope, setProgressDataScope] = useState<string | null>(null);
  const progress = progressDataScope === activeScopeKey ? progressData : [];
  const [activityData, setActivityData] = useState<ActivityDay[]>([]);
  const [activityScope, setActivityScope] = useState<string | null>(null);
  const activityDays = activityScope === activeScopeKey ? activityData : [];
  const [questions, setQuestions] = useState<ReferenceQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    const scope: ProgressScope = userId ? { type: "account", userId } : GUEST_PROGRESS_SCOPE;
    setLoading(true);
    setError(null);
    const refreshProgress = () => {
      void Promise.all([loadQuestionProgress(scope), loadActivityDays(scope)]).then(([records, days]) => {
        if (active) { setProgressData(records); setProgressDataScope(activeScopeKey); setActivityData(days); setActivityScope(activeScopeKey); }
      }).catch(() => {
        if (active) { setProgressData([]); setProgressDataScope(activeScopeKey); setActivityData([]); setActivityScope(activeScopeKey); }
      });
    };
    void Promise.all([loadQuestionProgress(scope), loadActivityDays(scope), loadReferenceQuestionBank()]).then(([records, days, bank]) => {
      if (!active) return;
      setProgressData(records);
      setProgressDataScope(activeScopeKey);
      setActivityData(days);
      setActivityScope(activeScopeKey);
      setQuestions(bank.questions);
      setLoading(false);
    }).catch((cause: unknown) => {
      if (!active) return;
      setError(cause instanceof Error ? cause.message : "Unable to load progress from this browser.");
      setProgressData([]);
      setProgressDataScope(activeScopeKey);
      setActivityData([]);
      setActivityScope(activeScopeKey);
      setLoading(false);
    });
    window.addEventListener(QUESTION_PROGRESS_UPDATED, refreshProgress);
    return () => { active = false; window.removeEventListener(QUESTION_PROGRESS_UPDATED, refreshProgress); };
  }, [authLoading, activeScopeKey, userId]);

  useEffect(() => {
    if (loading || !["#bookmarks", "#streak"].includes(window.location.hash)) return;
    const target = window.location.hash.slice(1);
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loading]);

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
    <div className={`application-shell${sidebarOpen ? " sidebar-is-open" : " sidebar-is-closed"}`}>
      <CollapsibleSidebar active="progress" open={sidebarOpen} onToggle={() => setSidebarOpen((value) => !value)} />
      {sidebarOpen && <button className="sidebar-backdrop" type="button" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} tabIndex={-1} />}
      <main className="progress-page">
      <nav className="topbar" aria-label="Main navigation">
        <div className="progress-topbar-start"><Brand />{!sidebarOpen && <SidebarOpenButton onClick={() => setSidebarOpen(true)} />}<a className="progress-product-switch" href="/practice"><ProgressIcon name="database" /> <span>SQL Practice</span><span aria-hidden="true">⌄</span></a></div>
        <div className="topbar-actions"><a className="nav-note" href="/practice"><ProgressIcon name="code" /> Practice questions</a><LearnNavLink /><AccountActions /><FeedbackLauncher /><ThemeToggle /></div><MobileNavigation />
      </nav>
      <header className="progress-heading">
        <div>
          <p className="eyebrow">{user ? "Your account progress" : "Your learning, on this device"}</p>
          <h1>Progress <span>Dashboard.</span></h1>
          <p>{user
            ? "Your practice history syncs to your account when you’re online. This browser keeps a copy for offline use. SQL text and query results are never stored here."
            : "Practice activity is saved in this browser. Sign in to sync it across devices, and choose whether to add this history to your account. SQL text and query results are never stored here."}</p>
        </div>
        <div className="progress-hero-art" aria-hidden="true"><svg viewBox="0 0 360 140" fill="none"><path d="M18 112c35-27 60-28 93-9 28-42 63-44 91-16 35-30 71-23 99 5 19-13 34-11 44 4v27H18z" fill="currentColor" opacity=".09"/><path d="M88 70c-19-28-33-31-44-30 5 17 18 28 44 30Zm8 5C82 45 82 31 89 17c13 16 16 34 7 58Zm178-2c13-20 27-25 39-24-5 16-18 25-39 24Z" fill="currentColor" opacity=".65"/><path d="M96 73 55 41m40 34-6-58m177 58 32-24" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/><path d="M133 47c0-10 23-18 52-18s52 8 52 18v61c0 10-23 18-52 18s-52-8-52-18V47Z" fill="currentColor" opacity=".72"/><ellipse cx="185" cy="47" rx="52" ry="18" fill="currentColor"/><path d="M133 76c0 10 23 18 52 18s52-8 52-18m-104 30c0 10 23 18 52 18s52-8 52-18" stroke="white" strokeOpacity=".75" strokeWidth="3"/><rect x="230" y="77" width="70" height="43" rx="9" fill="currentColor"/><path d="m248 91-8 7 8 7m30-14 8 7-8 7m-9-22-9 29" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/><rect x="273" y="9" width="58" height="37" rx="8" fill="currentColor" opacity=".82"/><text x="285" y="34" fill="white" fontSize="18" fontWeight="700">SQL</text></svg></div>
        <a className="primary-link" href="/practice">Continue practicing <span aria-hidden="true">↗</span></a>
      </header>
      {loading ? <LoadingState description={user ? "Reading your account’s practice history." : "Reading this browser’s practice history."} title="Gathering your progress" variant="panel" /> : error ? (
        <div className="catalogue-message catalogue-error" role="alert"><p>{error}</p><p>Your practice still works. Progress is unavailable in this browser session.</p></div>
      ) : (
        <>
          <section className="progress-stats" aria-label="Progress summary">
            <article className="progress-stat-card stat-attempted"><span className="progress-stat-icon"><ProgressIcon name="question" /></span><div><span>Questions attempted</span><strong>{attemptedCount}<small> / {questions.length}</small></strong></div></article>
            <article className="progress-stat-card stat-solved"><span className="progress-stat-icon"><ProgressIcon name="check" /></span><div><span>Questions solved</span><strong>{solvedCount}<small> / {questions.length}</small></strong></div></article>
            <article className="progress-stat-card stat-submissions"><span className="progress-stat-icon"><ProgressIcon name="send" /></span><div><span>Total submissions</span><strong>{attempts}</strong></div></article>
            <article className="progress-stat-card stat-completion"><span className="progress-stat-icon"><ProgressIcon name="target" /></span><div><span>Completion</span><strong>{questions.length ? Math.round((solvedCount / questions.length) * 100) : 0}<small>%</small></strong><div className="progress-stat-bar" role="progressbar" aria-label="Overall completion" aria-valuenow={questions.length ? Math.round((solvedCount / questions.length) * 100) : 0} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${questions.length ? (solvedCount / questions.length) * 100 : 0}%` }} /></div></div></article>
          </section>

          <StreakPanel activityDays={activityDays} />

          <section className="progress-breakdowns" aria-label="Progress breakdowns">
            <article className="progress-panel">
              <div className="progress-panel-heading"><h2><ProgressIcon name="layers" /> By Topic</h2><span>Question activity &amp; completion</span></div>
              <div className="progress-topic-list">
                <table className="progress-topic-table">
                  <thead><tr><th scope="col">Topic</th><th scope="col">Completion</th><th scope="col">Attempted</th><th scope="col">Solved</th><th scope="col">Total</th></tr></thead>
                  <tbody>
                    {topicStats.map(([topic, stat]) => {
                      const completion = stat.total ? Math.round((stat.solved / stat.total) * 100) : 0;
                      return <tr key={topic}>
                        <th scope="row"><a href={`/practice/topic/${encodeURIComponent(topicSlug(topic))}`}><ProgressIcon name={topic.toLowerCase().includes("join") ? "branch" : topic.toLowerCase().includes("basic") ? "filter" : topic.toLowerCase().includes("window") ? "chart" : "database"} />{topic}</a></th>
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
              <div className="progress-panel-heading"><h2><ProgressIcon name="chart" /> By Difficulty</h2><span>Estimated level</span></div>
              <div className="progress-difficulty-list">
                {difficultyStats.map(([level, stat]) => (
                  <div className="progress-difficulty-row" key={level}><span className={`difficulty-badge difficulty-${level.toLocaleLowerCase()}`}>{level}</span><div className="progress-topic-bar"><i style={{ width: `${stat.total ? (stat.solved / stat.total) * 100 : 0}%` }} /></div><small>{stat.solved} / {stat.total} solved</small></div>
                ))}
                <p className="progress-note"><ProgressIcon name="info" /> Difficulty is estimated from the reference SQL, not provided by the source.</p>
              </div>
            </article>
          </section>

          <section className="progress-panel progress-recent">
            <div className="progress-panel-heading"><h2><ProgressIcon name="clock" /> Recent Activity</h2><span>Latest attempts in this browser</span></div>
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
            </div> : <div className="progress-empty"><span className="progress-empty-art" aria-hidden="true"><ProgressIcon name="folder" /></span><h3>Your practice history starts here.</h3><p>{user ? "Run or check a query on a question to add progress to your account." : "Run or check a query on a question to save progress in this browser."}</p><a href="/practice">Browse Questions <span aria-hidden="true">→</span></a></div>}
          </section>

          <section className="progress-panel progress-bookmarks" id="bookmarks" aria-labelledby="saved-questions-heading">
            <div className="progress-panel-heading"><h2 id="saved-questions-heading"><ProgressIcon name="bookmark" /> Saved Questions</h2><span>{bookmarks.length} saved for later</span></div>
            {bookmarkError && <p className="bookmark-error" role="status">{bookmarkError}</p>}
            {bookmarks.length ? <div className="saved-question-list">{bookmarks.map((bookmark) => <div className="saved-question-row" key={bookmark.questionId}>
              <a href={`/practice/topic/${encodeURIComponent(topicSlug(bookmark.topic))}?question=${encodeURIComponent(bookmark.questionId)}`}><span>{bookmark.title}</span><small>{bookmark.topic}</small></a>
              <QuestionBookmarkButton title={bookmark.title} bookmarked onToggle={() => { void toggleBookmark({ id: bookmark.questionId, title: bookmark.title, topic: bookmark.topic }); }} />
            </div>)}</div> : <div className="saved-question-empty"><ProgressIcon name="bookmark" /><p>Save problems you want to return to. They’ll be here when you need them.</p><a href="/practice">Browse questions <span aria-hidden="true">→</span></a></div>}
          </section>
        </>
      )}
      <footer><a className="footer-brand" href="/">querio<span>.</span></a><span>Local to this browser. Never synced automatically.</span><a href="/" className="back-top">Home ↑</a></footer>
      </main>
    </div>
  );
}

function ProgressIcon({ name }: { name: string }) {
  const paths: Record<string, ReactNode> = {
    question: <><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2-3 4"/><path d="M12 17h.01"/><circle cx="12" cy="12" r="9"/></>,
    check: <><path d="m7 12 3 3 7-7"/><circle cx="12" cy="12" r="9"/></>,
    send: <><path d="m21 3-7.2 18-3.4-7.4L3 10.2z"/><path d="M21 3 10.4 13.6"/></>,
    target: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/><path d="m14 10 6-6"/></>,
    layers: <><path d="m12 3 9 5-9 5-9-5z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></>,
    chart: <><path d="M4 20v-6h4v6M10 20V9h4v11M16 20V4h4v16"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></>,
    database: <><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></>,
    code: <><path d="m8 8-4 4 4 4m8-8 4 4-4 4m-2-12-4 16"/></>,
    branch: <><path d="M6 3v12a3 3 0 0 0 3 3h9"/><circle cx="6" cy="3" r="2"/><circle cx="6" cy="21" r="2"/><circle cx="18" cy="18" r="2"/><path d="M6 15a3 3 0 0 1 3 3"/></>,
    filter: <><path d="M3 5h18l-7 8v5l-4 2v-7z"/></>,
    folder: <><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 10h18"/></>,
    bookmark: <path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18l-6-4-6 4z"/>,
  };
  return <svg className="progress-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" aria-hidden="true">{paths[name] ?? paths.database}</svg>;
}
