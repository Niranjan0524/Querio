"use client";

import { useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { FeedbackLauncher } from "@/components/feedback-launcher";
import { LearnNavLink } from "@/components/learn-nav-link";
import { MobileNavigation } from "@/components/mobile-navigation";
import { announceNavigationStart } from "@/components/navigation-loading-indicator";
import { AccountActions } from "@/features/account/account-actions";
import { SqlPlayground } from "@/features/practice/sql-playground";
import type { ReferenceQuestion } from "@/lib/content";

interface PracticeSessionProps {
  initialQuestion: ReferenceQuestion;
  questionCount: number;
  questionIndex: number;
  previousQuestionId?: string;
  nextQuestionId?: string;
  relatedQuestions: Array<{ id: string; title: string }>;
  relatedTopicHref: string;
  relatedTopicName: string;
}

export function PracticeSession({ initialQuestion, questionCount, questionIndex, previousQuestionId, nextQuestionId, relatedQuestions, relatedTopicHref, relatedTopicName }: PracticeSessionProps) {
  const router = useRouter();
  const question = initialQuestion;
  function move(nextId?: string) {
    if (nextId) {
      announceNavigationStart();
      router.push(`/practice/${encodeURIComponent(nextId)}`);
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
          <span className="ide-progress-label">Question {String(questionIndex + 1).padStart(3, "0")} of {questionCount}</span>
          <FeedbackLauncher /><ThemeToggle />
        </div>
        <MobileNavigation />
      </nav>
      <div className="ide-session-heading"><span className="question-topic-pill">{question.topic}</span><h1>{question.title}</h1><div className="ide-question-nav"><button onClick={() => move(previousQuestionId)} disabled={!previousQuestionId} type="button">← Previous</button><button onClick={() => move(nextQuestionId)} disabled={!nextQuestionId} type="button">Next →</button></div></div>
      <SqlPlayground activeQuestion={question} />
      <section className="practice-related-resources" aria-labelledby="practice-related-title">
        <div>
          <p className="eyebrow">Keep learning</p>
          <h2 id="practice-related-title">More {relatedTopicName} SQL practice</h2>
          <p>Continue with related questions, or browse the full topic collection.</p>
        </div>
        <ul>
          {relatedQuestions.map((related) => <li key={related.id}><a href={`/practice/${encodeURIComponent(related.id)}`}>{related.title}</a></li>)}
          <li><a href={relatedTopicHref}>Browse all {relatedTopicName} practice questions</a></li>
          <li><a href="/learn">Review the free SQL lessons</a></li>
        </ul>
      </section>
    </main>
  );
}
