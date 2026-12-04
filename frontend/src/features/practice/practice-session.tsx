"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { LearnNavLink } from "@/components/learn-nav-link";
import { MobileNavigation } from "@/components/mobile-navigation";
import { LoadingState } from "@/components/loading-state";
import { announceNavigationStart } from "@/components/navigation-loading-indicator";
import { AccountActions } from "@/features/account/account-actions";
import { SqlPlayground } from "@/features/practice/sql-playground";
import { loadReferenceQuestionBank, type ReferenceQuestion } from "@/lib/content";

interface PracticeSessionProps { questionId: string }

export function PracticeSession({ questionId }: PracticeSessionProps) {
  const router = useRouter();
  const [questions, setQuestions] = useState<ReferenceQuestion[]>([]);
  const [question, setQuestion] = useState<ReferenceQuestion | null>(null);
  const [loading, setLoading] = useState(true);
  const [hintOpen, setHintOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setQuestion(null);
    void loadReferenceQuestionBank().then((bank) => {
      if (!active) return;
      setQuestions(bank.questions);
      setQuestion(bank.questions.find((item) => item.id === questionId) ?? null);
      setLoading(false);
    }).catch((cause: unknown) => {
      if (!active) return;
      setError(cause instanceof Error ? cause.message : "Unable to load this question.");
      setLoading(false);
    });
    return () => { active = false; };
  }, [questionId]);

  const index = questions.findIndex((item) => item.id === questionId);
  function move(offset: number) {
    const next = questions[index + offset];
    if (next) {
      announceNavigationStart();
      router.push(`/practice/${encodeURIComponent(next.id)}`);
    }
  }

  return (
    <main className="ide-page">
      <nav className="ide-topbar" aria-label="Practice workspace navigation">
        <a className="brand" href="/" aria-label="Querio home"><span className="brand-mark" aria-hidden="true">q</span><span>querio</span></a>
        <div className="ide-topbar-actions">
          <a className="ide-back-link" href="/practice">← All questions</a>
          <a className="ide-back-link" href="/dashboard">Progress</a>
          <LearnNavLink workspace />
          <AccountActions />
          {question && <span className="ide-progress-label">Question {String(index + 1).padStart(3, "0")} of {questions.length}</span>}
          <ThemeToggle />
        </div>
        <MobileNavigation />
      </nav>
      {loading ? <div className="ide-load-state"><LoadingState description="Loading the prompt and setting up the editor." title="Opening your practice workspace" variant="page" /></div> : error ? <div className="ide-load-state" role="alert">{error}</div> : !question ? (
        <div className="ide-load-state" role="alert"><h1>Question not found</h1><a href="/practice">Browse all questions</a></div>
      ) : (
        <>
          <div className="ide-session-heading"><span className="question-topic-pill">{question.topic}</span><h1>{question.title}</h1><div className="ide-question-nav"><button onClick={() => move(-1)} disabled={index <= 0} type="button">← Previous</button><button onClick={() => move(1)} disabled={index < 0 || index >= questions.length - 1} type="button">Next →</button></div></div>
          <SqlPlayground activeQuestion={question} />
        </>
      )}
    </main>
  );
}
