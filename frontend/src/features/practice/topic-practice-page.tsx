"use client";

import { useEffect, useMemo, useState } from "react";
import { LoadingState } from "@/components/loading-state";
import { ThemeToggle } from "@/components/theme-toggle";
import { LearnNavLink } from "@/components/learn-nav-link";
import { MobileNavigation } from "@/components/mobile-navigation";
import { AccountActions } from "@/features/account/account-actions";
import { SqlPlayground } from "@/features/practice/sql-playground";
import { HowItWorksBanner } from "@/features/practice/workspace-panels";
import { estimateDifficulty, topicSlug } from "@/features/problems/question-metadata";
import { loadReferenceQuestionBank, type ReferenceQuestion } from "@/lib/content";

interface TopicPracticePageProps { topicSlug: string; initialQuestionId?: string; returnToLesson?: { id: string; title: string } }

export function TopicPracticePage({ topicSlug: topicKey, initialQuestionId, returnToLesson }: TopicPracticePageProps) {
  const [allQuestions, setAllQuestions] = useState<ReferenceQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(initialQuestionId ?? null);
  const [search, setSearch] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("all");
  const [sortBy, setSortBy] = useState("source");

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
  const filteredQuestions = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    const result = questions.filter((question) => {
      const matchesSearch = !term || `${question.title} ${question.topic} ${question.prompt_html.replace(/<[^>]*>/g, " ")}`.toLocaleLowerCase().includes(term);
      return matchesSearch && (difficultyFilter === "all" || estimateDifficulty(question) === difficultyFilter);
    });
    if (sortBy === "title") result.sort((a, b) => a.title.localeCompare(b.title));
    else if (sortBy === "easy") result.sort((a, b) => ["Easy", "Medium", "Hard"].indexOf(estimateDifficulty(a)) - ["Easy", "Medium", "Hard"].indexOf(estimateDifficulty(b)) || a.source_index - b.source_index);
    else if (sortBy === "hard") result.sort((a, b) => ["Hard", "Medium", "Easy"].indexOf(estimateDifficulty(a)) - ["Hard", "Medium", "Easy"].indexOf(estimateDifficulty(b)) || a.source_index - b.source_index);
    else result.sort((a, b) => a.source_index - b.source_index);
    return result;
  }, [questions, search, difficultyFilter, sortBy]);

  // Keep the editor selection independent from the list controls. Filtering can
  // hide the selected row, but it must not replace the question in the workspace.
  const activeQuestion = questions.find((question) => question.id === selectedId) ?? questions[0] ?? null;
  const topicName = questions[0]?.topic;

  return (
    <main className="topic-practice-page">
      <nav className="ide-topbar" aria-label="Practice workspace navigation">
        <a className="brand" href="/" aria-label="Querio home"><span className="brand-mark" aria-hidden="true">q</span><span>querio</span></a>
        <div className="ide-topbar-actions"><a className="ide-back-link" href="/practice">← All topics</a><a className="ide-back-link" href="/dashboard">Progress</a><LearnNavLink workspace /><AccountActions /><ThemeToggle /></div><MobileNavigation />
      </nav>
      <header className="topic-practice-heading">
        <div className="topic-practice-title-group"><div><p className="eyebrow">Topic practice</p><h1>{topicName ?? "SQL practice"}</h1><p>{questions.length} {questions.length === 1 ? "question" : "questions"} in this topic · Difficulty levels are estimates</p>
          {returnToLesson && <a className="practice-course-return" href={`/learn/${encodeURIComponent(returnToLesson.id)}`}><span aria-hidden="true">←</span> Back to {returnToLesson.title}</a>}</div>
          <span className="topic-practice-count">{activeQuestion ? `Question ${questions.indexOf(activeQuestion) + 1} of ${questions.length}` : ""}</span>
        </div>
        <HowItWorksBanner />
      </header>
      {loading ? <LoadingState description="Preparing the editor and question list." title="Loading topic questions" variant="panel" /> : error ? <div className="catalogue-message catalogue-error" role="alert">{error}</div> : !questions.length ? (
        <div className="catalogue-message catalogue-error" role="alert">This topic could not be found. <a href="/practice">Browse all topics</a>.</div>
      ) : (
        <>
          {activeQuestion && <SqlPlayground activeQuestion={activeQuestion} />}
          <section className="topic-question-list" aria-labelledby="topic-questions-title">
            <div className="topic-question-list-heading"><h2 id="topic-questions-title">Questions</h2><span>{filteredQuestions.length} of {questions.length} · Select a question to practice</span></div>
            <div className="topic-question-tools">
              <label className="topic-question-search"><span className="sr-only">Search questions</span><span aria-hidden="true">⌕</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search questions" /></label>
              <label className="topic-question-select"><span>Difficulty</span><select value={difficultyFilter} onChange={(event) => setDifficultyFilter(event.target.value)}><option value="all">All levels</option><option value="Easy">Easy</option><option value="Medium">Medium</option><option value="Hard">Hard</option></select></label>
              <label className="topic-question-select"><span>Sort</span><select value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option value="source">Original order</option><option value="title">Title A–Z</option><option value="easy">Easiest first</option><option value="hard">Hardest first</option></select></label>
            </div>
            <div className="topic-question-scroll">
              {filteredQuestions.length ? filteredQuestions.map((question, index) => (
                <button aria-pressed={activeQuestion?.id === question.id} className="topic-question-row" key={question.id} onClick={() => setSelectedId(question.id)} type="button">
                  <span className="topic-question-index">{String(index + 1).padStart(2, "0")}</span>
                  <span className="topic-question-title">{question.title}<small className="topic-question-tag">{question.topic}</small></span>
                  <span className={`difficulty-badge difficulty-${estimateDifficulty(question).toLocaleLowerCase()}`}>{estimateDifficulty(question)}</span>
                  <span className="topic-question-arrow" aria-hidden="true">↗</span>
                </button>
              )) : <p className="no-questions">No questions match those filters.</p>}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
