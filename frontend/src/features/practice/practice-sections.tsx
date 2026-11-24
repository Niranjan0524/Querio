"use client";

import { useState } from "react";
import { ProblemCatalogue } from "@/features/problems/problem-catalogue";
import { SqlPlayground } from "@/features/practice/sql-playground";
import type { ReferenceQuestion } from "@/lib/content";

export function PracticeSections() {
  const [activeQuestion, setActiveQuestion] = useState<ReferenceQuestion | null>(null);

  function practiceQuestion(question: ReferenceQuestion) {
    setActiveQuestion(question);
    window.setTimeout(() => document.getElementById("practice")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }

  return (
    <>
      <section className="practice-section" id="practice" aria-labelledby="practice-title">
        <div className="practice-heading">
          <div>
            <p className="eyebrow">Practice database</p>
            <h2 id="practice-title">Explore and practice.</h2>
          </div>
          <p>Browse both table groups, inspect their columns and sample rows, then try a query. Everything runs locally in your browser.</p>
        </div>
        <SqlPlayground activeQuestion={activeQuestion} />
      </section>

      <section className="problem-section" id="questions" aria-labelledby="questions-title">
        <div className="practice-heading">
          <div>
            <p className="eyebrow">Reference question bank</p>
            <h2 id="questions-title">Find your next problem.</h2>
          </div>
          <p>Search and filter 156 imported prompts by topic. Difficulty labels are not available in the source set.</p>
        </div>
        <ProblemCatalogue
          activeQuestionId={activeQuestion?.id ?? null}
          onPracticeQuestion={practiceQuestion}
        />
      </section>
    </>
  );
}
