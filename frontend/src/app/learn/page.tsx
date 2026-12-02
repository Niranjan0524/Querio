import type { Metadata } from "next";
import { LearnNavLink } from "@/components/learn-nav-link";
import { courseModules } from "@/lib/learning-content";

export const metadata: Metadata = {
  title: "Learn SQL — Querio",
  description: "A guided SQL course from your first query to interview-ready patterns, using Querio's SQLite practice dataset.",
};

function BookIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M4 5.5c3.1-.8 5.8-.2 8 1.8v12c-2.2-2-4.9-2.6-8-1.8v-12Zm16 0c-3.1-.8-5.8-.2-8 1.8v12c2.2-2 4.9-2.6 8-1.8v-12Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>;
}

function ArrowIcon() {
  return <svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="M4 10h11m-4-4 4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

export default function LearnPage() {
  const totalMinutes = courseModules.reduce((sum, module) => sum + module.estimated_minutes, 0);

  return (
    <main className="learn-page">
      <nav className="topbar learn-topbar" aria-label="Main navigation">
        <a className="brand" href="/" aria-label="Querio home"><span className="brand-mark" aria-hidden="true">q</span><span>querio</span></a>
        <div className="topbar-actions"><a className="nav-note" href="/practice">Practice questions</a><LearnNavLink active /></div>
      </nav>

      <header className="learn-hero">
        <div className="learn-hero-copy">
          <p className="eyebrow"><span className="learn-eyebrow-icon"><BookIcon /></span> THE QUERIO SQL COURSE</p>
          <h1>From your first query<br /><span>to interview ready.</span></h1>
          <p>A practical, step-by-step path through SQL. Learn each idea, see it against real tables, and build toward the patterns interviewers ask about.</p>
          <div className="learn-hero-actions">
            <a className="primary-link" href={`/learn/${courseModules[0].lesson_id}`}>Start learning <ArrowIcon /></a>
            <span className="learn-course-meta">15 lessons <i /> About {Math.round(totalMinutes / 60)} hours</span>
          </div>
        </div>
        <div className="learn-hero-card" aria-label="Course overview">
          <div className="learn-hero-card-top"><span className="learn-hero-glyph"><BookIcon /></span><span className="learn-pill">SQLite · SQL Practice Lab</span></div>
          <p className="learn-hero-card-label">YOUR LEARNING PATH</p>
          <strong>One database.<br />Every concept builds.</strong>
          <div className="learn-progress-track"><span /></div>
          <div className="learn-hero-card-foot"><span>Foundations → interview patterns</span><span>15 lessons</span></div>
        </div>
      </header>

      <section className="learn-curriculum" aria-labelledby="curriculum-title">
        <div className="learn-section-heading"><div><p className="eyebrow">THE CURRICULUM</p><h2 id="curriculum-title">Build your SQL toolkit.</h2></div><p>Follow the path in order, or jump to a concept you want to strengthen.</p></div>
        <ol className="learn-module-list">
          {courseModules.map((module) => (
            <li key={module.id}>
              <a className="learn-module-card" href={`/learn/${module.lesson_id}`}>
                <span className="learn-module-number">{String(module.order).padStart(2, "0")}</span>
                <span className="learn-module-copy"><strong>{module.title}</strong><span>{module.description}</span></span>
                <span className="learn-module-time">{module.estimated_minutes} min</span>
                <span className="learn-module-arrow"><ArrowIcon /></span>
              </a>
            </li>
          ))}
        </ol>
      </section>
      <footer className="learn-footer"><span>Examples run on Querio's browser-based SQLite practice dataset.</span><a href="/practice">Open practice <ArrowIcon /></a></footer>
    </main>
  );
}
