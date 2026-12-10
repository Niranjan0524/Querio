"use client";

import { useEffect, useMemo, useState } from "react";
import { LoadingState } from "@/components/loading-state";
import { ThemeToggle } from "@/components/theme-toggle";
import { LearnNavLink } from "@/components/learn-nav-link";
import { MobileNavigation } from "@/components/mobile-navigation";
import { CollapsibleSidebar, SidebarOpenButton } from "@/components/collapsible-sidebar";
import { AccountActions, Brand } from "@/features/account/account-actions";
import { QuestionBookmarkButton } from "@/features/bookmarks/question-bookmark-button";
import { useQuestionBookmarks } from "@/features/bookmarks/use-question-bookmarks";
import { SqlPlayground } from "@/features/practice/sql-playground";
import { estimateDifficulty, topicSlug } from "@/features/problems/question-metadata";
import { loadReferenceQuestionBank, type ReferenceQuestion } from "@/lib/content";

interface TopicPracticePageProps { topicSlug: string; initialQuestionId?: string; returnToLesson?: { id: string; title: string } }

export function TopicPracticePage({ topicSlug: topicKey, initialQuestionId, returnToLesson }: TopicPracticePageProps) {
  const { bookmarkedIds, toggle: toggleBookmark } = useQuestionBookmarks();
  const [allQuestions, setAllQuestions] = useState<ReferenceQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(initialQuestionId ?? null);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    let active = true;
    void loadReferenceQuestionBank().then((bank) => {
      if (!active) return;
      setAllQuestions(bank.questions);
      setLoading(false);
    }).catch((cause: unknown) => {
      if (!active) return;
      setError(cause instanceof Error ? cause.message : "Unable to load questions.");
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const questions = useMemo(
    () => allQuestions.filter((question) => topicSlug(question.topic) === topicKey),
    [allQuestions, topicKey],
  );
  const activeQuestion = questions.find((question) => question.id === selectedId) ?? questions[0] ?? null;
  const activeIndex = activeQuestion ? questions.findIndex((question) => question.id === activeQuestion.id) : -1;
  const activeDifficulty = activeQuestion ? estimateDifficulty(activeQuestion) : null;
  const topicName = questions[0]?.topic;

  return (
    <div className={`application-shell practice-workspace-shell${sidebarOpen ? " sidebar-is-open" : " sidebar-is-closed"}`}>
      <CollapsibleSidebar active="practice" open={sidebarOpen} onToggle={() => setSidebarOpen(false)} />
      {sidebarOpen && <button className="sidebar-backdrop" type="button" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} tabIndex={-1} />}
      <main className="topic-practice-page">
      <nav className="ide-topbar" aria-label="Practice workspace navigation">
        <div className="problem-solving-header-brand"><Brand />{sidebarOpen ? <button className="sidebar-close-button" type="button" onClick={() => setSidebarOpen(false)} aria-label="Close sidebar" title="Close sidebar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8"/></svg></button> : <SidebarOpenButton onClick={() => setSidebarOpen(true)} />}</div>
        <div className="problem-solving-top-links"><a className="practice-topbar-topics" href="/practice" aria-label="All topics"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg><span>All Topics</span><svg className="nav-chevron" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></a><a href="/dashboard"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 20v-6M10 20V9M16 20V4M22 20H2"/></svg><span>Progress</span></a><LearnNavLink workspace /></div>
        <div className="ide-topbar-actions"><AccountActions /><ThemeToggle /></div><MobileNavigation />
      </nav>
      <header className="topic-practice-heading">
        <div className="topic-practice-title-group"><div className="topic-practice-title-copy"><a className="topic-practice-back" href="/practice">← &nbsp;Topic Practice</a><h1>{topicName ?? "SQL practice"}</h1><p>{questions.length} {questions.length === 1 ? "question" : "questions"} in this topic · Difficulty levels are estimates</p>
          {returnToLesson && <a className="practice-course-return" href={`/learn/${encodeURIComponent(returnToLesson.id)}`}><span aria-hidden="true">←</span> Back to {returnToLesson.title}</a>}</div>
          {activeQuestion && <div className="topic-heading-right"><div className="topic-practice-illustration" aria-hidden="true"><span className="illustration-cloud"/><span className="illustration-db"><i/><i/></span><span className="illustration-code">&lt;/&gt;</span><span className="illustration-leaf">◡</span></div><div className="topic-question-tools"><nav className="topic-question-navigation" aria-label="Topic question navigation">
            <button type="button" aria-label="Previous question" disabled={activeIndex <= 0} onClick={() => setSelectedId(questions[activeIndex - 1]?.id ?? null)}><span aria-hidden="true">←</span><span>Previous</span></button>
            <span className="topic-question-position" aria-live="polite" aria-atomic="true"><small>QUESTION</small><strong>{String(activeIndex + 1).padStart(2, "0")}<i>/</i>{String(questions.length).padStart(2, "0")}</strong></span>
            <button type="button" aria-label="Next question" disabled={activeIndex < 0 || activeIndex >= questions.length - 1} onClick={() => setSelectedId(questions[activeIndex + 1]?.id ?? null)}><span>Next</span><span aria-hidden="true">→</span></button>
          </nav><div className="topic-question-actions"><span aria-label={`Difficulty: ${activeDifficulty}`} className={`difficulty-badge topic-question-difficulty difficulty-${activeDifficulty?.toLowerCase()}`}>{activeDifficulty}</span><QuestionBookmarkButton title={activeQuestion.title} bookmarked={bookmarkedIds.has(activeQuestion.id)} onToggle={() => { void toggleBookmark(activeQuestion); }} /></div></div></div>}
        </div>
        {activeQuestion && <nav className="topic-question-steps" aria-label="Choose a question">{questions.map((question, index) => <button key={question.id} type="button" aria-current={index === activeIndex ? "step" : undefined} aria-label={`Question ${index + 1}`} onClick={() => setSelectedId(question.id)}>{index + 1}</button>)}</nav>}
      </header>
      {loading ? <LoadingState description="Preparing the editor and question navigation." title="Loading topic questions" variant="panel" /> : error ? <div className="catalogue-message catalogue-error" role="alert">{error}</div> : !questions.length ? (
        <div className="catalogue-message catalogue-error" role="alert">This topic could not be found. <a href="/practice">Browse all topics</a>.</div>
      ) : (
        <>
          {activeQuestion && <SqlPlayground activeQuestion={activeQuestion} />}
        </>
      )}
      </main>
    </div>
  );
}
