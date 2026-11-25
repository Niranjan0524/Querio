"use client";

import { useEffect, useMemo, useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { SqlPlayground } from "@/features/practice/sql-playground";
import { loadReferenceQuestionBank, type ReferenceQuestion } from "@/lib/content";

interface TopicPracticePageProps { topicSlug: string }
type Difficulty = "Easy" | "Medium" | "Hard";

function estimateDifficulty(question: ReferenceQuestion): Difficulty {
  const sql = question.solution_sql.toLocaleUpperCase();
  const joins = (sql.match(/\bJOIN\b/g) ?? []).length;
  if (/\bOVER\s*\(|\bWITH\s+\w+\s+AS\b|\bRECURSIVE\b|\bEXISTS\b|\bINTERSECT\b|\bEXCEPT\b/.test(sql) || joins >= 2 || /\(\s*SELECT\b/.test(sql)) return "Hard";
  if (joins > 0 || /\bGROUP\s+BY\b|\bHAVING\b|\bCASE\b|\bUNION\b|\b(COUNT|SUM|AVG|MIN|MAX)\s*\(/.test(sql)) return "Medium";
  return "Easy";
}

function slugify(topic: string) {
  return topic.toLocaleLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function TopicPracticePage({ topicSlug }: TopicPracticePageProps) {
  const [allQuestions, setAllQuestions] = useState<ReferenceQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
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
    () => allQuestions.filter((question) => slugify(question.topic) === topicSlug),
    [allQuestions, topicSlug],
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

  const activeQuestion = filteredQuestions.find((question) => question.id === selectedId) ?? filteredQuestions[0] ?? null;
  const topicName = questions[0]?.topic;

  useEffect(() => {
    if (filteredQuestions.length && !filteredQuestions.some((question) => question.id === selectedId)) setSelectedId(filteredQuestions[0].id);
  }, [filteredQuestions, selectedId]);

  return (
    <main className="topic-practice-page">
      <nav className="ide-topbar" aria-label="Practice workspace navigation">
        <a className="brand" href="/" aria-label="Querio home"><span className="brand-mark" aria-hidden="true">q</span><span>querio</span></a>
        <div className="ide-topbar-actions"><a className="ide-back-link" href="/practice">← All topics</a><ThemeToggle /></div>
      </nav>
      <header className="topic-practice-heading">
        <div><p className="eyebrow">Topic practice</p><h1>{topicName ?? "SQL practice"}</h1><p>{questions.length} {questions.length === 1 ? "question" : "questions"} in this topic · Difficulty levels are estimates</p></div>
        <span className="topic-practice-count">{activeQuestion ? `Question ${questions.indexOf(activeQuestion) + 1} of ${questions.length}` : ""}</span>
      </header>
      {loading ? <div className="catalogue-message" role="status">Loading topic questions…</div> : error ? <div className="catalogue-message catalogue-error" role="alert">{error}</div> : !questions.length ? (
        <div className="catalogue-message catalogue-error" role="alert">This topic could not be found. <a href="/practice">Browse all topics</a>.</div>
      ) : (
        <>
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
          {activeQuestion && <SqlPlayground activeQuestion={activeQuestion} />}
        </>
      )}
    </main>
  );
}
