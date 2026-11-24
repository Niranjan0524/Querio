"use client";

import { useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { ProblemCatalogue } from "@/features/problems/problem-catalogue";
import type { ReferenceQuestion } from "@/lib/content";

export function PracticeCataloguePage() {
  const router = useRouter();
  function openQuestion(question: ReferenceQuestion) {
    router.push(`/practice/${encodeURIComponent(question.id)}`);
  }

  return (
    <main className="page-shell">
      <nav className="topbar" aria-label="Main navigation">
        <a className="brand" href="/" aria-label="Querio home"><span className="brand-mark" aria-hidden="true">q</span><span>querio</span></a>
        <div className="topbar-actions"><a className="nav-note" href="/">Sample workspace</a><ThemeToggle /></div>
      </nav>
      <section className="problem-section practice-catalogue-page" aria-labelledby="questions-title">
        <div className="practice-heading">
          <div><p className="eyebrow">Interview practice</p><h1 id="questions-title">Find your next problem.</h1></div>
          <p>Search 156 prompts and filter by topic. Pick a challenge to open its SQL workspace.</p>
        </div>
        <ProblemCatalogue activeQuestionId={null} onPracticeQuestion={openQuestion} />
      </section>
      <footer><a className="footer-brand" href="/">querio<span>.</span></a><span>Choose a topic. Write a query. Build confidence.</span><a href="/" className="back-top">Home ↑</a></footer>
    </main>
  );
}
