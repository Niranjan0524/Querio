"use client";

import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { loadReferenceQuestionBank, type ReferenceQuestionBank } from "@/lib/content";

function topicSlug(topic: string) {
  return topic.toLocaleLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function PracticeCataloguePage() {
  const [bank, setBank] = useState<ReferenceQuestionBank | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadReferenceQuestionBank().then((loadedBank) => {
      if (active) setBank(loadedBank);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Unable to load topics.");
    });
    return () => { active = false; };
  }, []);

  const topics = bank ? [...new Set(bank.questions.map((question) => question.topic))]
    .sort((a, b) => a.localeCompare(b)).map((topic) => ({
      name: topic,
      count: bank.questions.filter((question) => question.topic === topic).length,
      slug: topicSlug(topic),
    })) : [];

  return (
    <main className="page-shell">
      <nav className="topbar" aria-label="Main navigation">
        <a className="brand" href="/" aria-label="Querio home"><span className="brand-mark" aria-hidden="true">q</span><span>querio</span></a>
        <div className="topbar-actions"><a className="nav-note" href="/">Sample workspace</a><ThemeToggle /></div>
      </nav>
      <section className="problem-section practice-catalogue-page topic-directory" aria-labelledby="questions-title">
        <div className="practice-heading">
          <div><p className="eyebrow">Interview practice</p><h1 id="questions-title">Choose a topic.</h1></div>
          <p>Pick a skill area to see its questions and open a focused SQL workspace.</p>
        </div>
        {error ? <div className="catalogue-message catalogue-error" role="alert">{error}</div> : !bank ? (
          <div className="catalogue-message" role="status">Loading topics…</div>
        ) : (
          <div className="topic-button-grid" aria-label="SQL practice topics">
            {topics.map((topic, index) => (
              <a className="topic-button-card" href={`/practice/topic/${encodeURIComponent(topic.slug)}`} key={topic.slug}>
                <span className="topic-button-number">{String(index + 1).padStart(2, "0")}</span>
                <span className="topic-button-name">{topic.name}</span>
                <span className="topic-button-count">{topic.count} {topic.count === 1 ? "question" : "questions"}</span>
                <span className="topic-button-arrow" aria-hidden="true">↗</span>
              </a>
            ))}
          </div>
        )}
      </section>
      <footer><a className="footer-brand" href="/">querio<span>.</span></a><span>Choose a topic. Write a query. Build confidence.</span><a href="/" className="back-top">Home ↑</a></footer>
    </main>
  );
}
