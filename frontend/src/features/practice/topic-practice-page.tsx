"use client";

import { useEffect, useMemo, useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { SqlPlayground } from "@/features/practice/sql-playground";
import { loadReferenceQuestionBank, type ReferenceQuestion } from "@/lib/content";

interface TopicPracticePageProps { topicSlug: string }

function slugify(topic: string) {
  return topic.toLocaleLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function TopicPracticePage({ topicSlug }: TopicPracticePageProps) {
  const [allQuestions, setAllQuestions] = useState<ReferenceQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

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
  const activeQuestion = questions.find((question) => question.id === selectedId) ?? questions[0] ?? null;
  const topicName = questions[0]?.topic;

  useEffect(() => {
    if (questions.length && !questions.some((question) => question.id === selectedId)) setSelectedId(questions[0].id);
  }, [questions, selectedId]);

  return (
    <main className="topic-practice-page">
      <nav className="ide-topbar" aria-label="Practice workspace navigation">
        <a className="brand" href="/" aria-label="Querio home"><span className="brand-mark" aria-hidden="true">q</span><span>querio</span></a>
        <div className="ide-topbar-actions"><a className="ide-back-link" href="/practice">← All topics</a><ThemeToggle /></div>
      </nav>
      <header className="topic-practice-heading">
        <div><p className="eyebrow">Topic practice</p><h1>{topicName ?? "SQL practice"}</h1><p>{questions.length} {questions.length === 1 ? "question" : "questions"} in this topic</p></div>
        <span className="topic-practice-count">{activeQuestion ? `Question ${questions.indexOf(activeQuestion) + 1} of ${questions.length}` : ""}</span>
      </header>
      {loading ? <div className="catalogue-message" role="status">Loading topic questions…</div> : error ? <div className="catalogue-message catalogue-error" role="alert">{error}</div> : !questions.length ? (
        <div className="catalogue-message catalogue-error" role="alert">This topic could not be found. <a href="/practice">Browse all topics</a>.</div>
      ) : (
        <>
          <section className="topic-question-list" aria-labelledby="topic-questions-title">
            <div className="topic-question-list-heading"><h2 id="topic-questions-title">Questions</h2><span>Select a question to practice</span></div>
            <div className="topic-question-scroll">
              {questions.map((question, index) => (
                <button aria-pressed={activeQuestion?.id === question.id} className="topic-question-row" key={question.id} onClick={() => setSelectedId(question.id)} type="button">
                  <span className="topic-question-index">{String(index + 1).padStart(2, "0")}</span>
                  <span className="topic-question-title">{question.title}<small>{question.topic}</small></span>
                  <span className="topic-question-arrow" aria-hidden="true">↗</span>
                </button>
              ))}
            </div>
          </section>
          {activeQuestion && <SqlPlayground activeQuestion={activeQuestion} />}
        </>
      )}
    </main>
  );
}
