import type { Metadata } from "next";
import { LearnNavLink } from "@/components/learn-nav-link";
import { ThemeToggle } from "@/components/theme-toggle";
import { FeedbackLauncher } from "@/components/feedback-launcher";
import { MobileNavigation } from "@/components/mobile-navigation";
import { courseModules } from "@/lib/learning-content";
import { pageMetadata } from "@/lib/site-metadata";

export const metadata: Metadata = pageMetadata(
  "/learn",
  "Learn SQL Online: Free Guided SQL Lessons",
  "Learn SQL online with 15 free guided lessons, runnable examples, and practice—from your first query through joins, aggregation, subqueries, and window functions.",
);

function BookIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M4 5.5c3.1-.8 5.8-.2 8 1.8v12c-2.2-2-4.9-2.6-8-1.8v-12Zm16 0c-3.1-.8-5.8-.2-8 1.8v12c2.2-2 4.9-2.6 8-1.8v-12Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>;
}

function DatabaseIcon() {
  return <svg aria-hidden="true" viewBox="0 0 64 64" fill="none"><ellipse cx="32" cy="13" rx="19" ry="7" /><path d="M13 13v37c0 4 8.5 7 19 7s19-3 19-7V13M13 25c0 4 8.5 7 19 7s19-3 19-7M13 38c0 4 8.5 7 19 7s19-3 19-7" /></svg>;
}

function ArrowIcon() {
  return <svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="M4 10h11m-4-4 4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function ModuleIcon({ order }: { order: number }) {
  const paths = [
    <><ellipse cx="12" cy="5" rx="7.5" ry="3" /><path d="M4.5 5v7c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V5M4.5 12v7c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-7" /></>,
    <><path d="m8 5-7 7 7 7M16 5l7 7-7 7" /><path d="m14 4-4 16" /></>,
    <><path d="M3 4h18l-7 8v6l-4 2v-8L3 4Z" /></>,
    <><path d="M7 4v16m0 0-3-3m3 3 3-3M17 20V4m0 0-3 3m3-3 3 3" /></>,
    <><path d="M12 3 4 12h7l-1 9 10-12h-7l-1-6Z" /></>,
    <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2m-8 3h2" /></>,
    <><path d="M4 20V10m5 10V4m5 16v-7m5 7V7" /><path d="M2 20h20" /></>,
    <><path d="M9 18h6M10 22h4M8 14a7 7 0 1 1 8 0c-1 .7-1.5 1.5-1.5 2.5h-5C9.5 15.5 9 14.7 8 14Z" /></>,
    <><path d="M4 5h16M4 12h16M4 19h16" /><circle cx="7" cy="5" r="1.3" /><circle cx="17" cy="12" r="1.3" /><circle cx="10" cy="19" r="1.3" /></>,
    <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5M8 10h5m-2.5-2.5v5" /></>,
    <><path d="M4 5h16M4 12h16M4 19h16" /><path d="m8 9 3 3-3 3m5 0h4" /></>,
    <><path d="M3 19h18M5 16l4-5 4 2 6-8" /><path d="M15 5h4v4" /></>,
    <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>,
    <><path d="M4 4h10l6 6v10H4z" /><path d="M14 4v6h6m-12 4h8m-8 4h6" /></>,
    <><path d="M4 18a8 8 0 1 1 16 0" /><path d="m12 14 4-5m-4 5H8" /><circle cx="12" cy="18" r="1" /></>,
  ];
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{paths[(order - 1) % paths.length]}</svg>;
}

export default function LearnPage() {
  const totalMinutes = courseModules.reduce((sum, module) => sum + module.estimated_minutes, 0);

  return (
    <main className="learn-page">
      <nav className="topbar learn-topbar" aria-label="Main navigation">
        <a className="brand" href="/" aria-label="Querio home"><span className="brand-mark" aria-hidden="true">q</span><span>querio</span></a>
        <div className="topbar-actions"><a className="nav-note" href="/practice">Practice questions</a><LearnNavLink active /><FeedbackLauncher /><ThemeToggle defaultTheme="light" /></div><MobileNavigation />
      </nav>

      <header className="learn-hero">
        <div className="learn-hero-copy">
          <p className="eyebrow"><span className="learn-eyebrow-icon"><BookIcon /></span> QUERIO <span className="learn-path-chip">LEARNING PATH</span></p>
          <h1>Learn SQL Online,<br /><span>one query at a time.</span></h1>
          <p>Follow 15 free SQL lessons from your first query to interview-ready patterns. Learn each concept with clear explanations and runnable examples, then practice it against realistic tables.</p>
          <div className="learn-hero-actions">
            <a className="primary-link" href={`/learn/${courseModules[0].lesson_id}`}>Start learning <ArrowIcon /></a>
            <span className="learn-course-meta">15 lessons <i /> About {Math.round(totalMinutes / 60)} hours</span>
          </div>
        </div>
        <div className="learn-hero-visual" aria-hidden="true">
          <div className="learn-orbit learn-orbit-one" /><div className="learn-orbit learn-orbit-two" />
          <div className="learn-database-art"><DatabaseIcon /><span /><span /></div>
          <div className="learn-query-float"><div><i /><i /><i /><span>SQLite</span></div><code><b>SELECT</b> insight<br /><b>FROM</b> practice<br /><b>WHERE</b> ready = <em>true</em>;</code><span className="learn-query-play"><svg viewBox="0 0 20 20" fill="none"><path d="m7 4.5 8 5.5-8 5.5v-11Z" fill="currentColor" /></svg></span></div>
          <span className="learn-art-caption">One database · 15 lessons</span>
        </div>
      </header>

      <div className="learn-feature-strip" aria-label="Course features">
        <div><span className="learn-feature-icon feature-structured"><svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.5" /><path d="m8.5 12 2.2 2.2 4.8-5" /></svg></span><span><strong>Structured path</strong><small>Learn in the right order</small></span></div>
        <div><span className="learn-feature-icon feature-hands-on"><svg viewBox="0 0 24 24" fill="none"><path d="m8 7-5 5 5 5m8-10 5 5-5 5m-2-12-4 14" /></svg></span><span><strong>Hands-on SQL</strong><small>Practice with real queries</small></span></div>
        <div><span className="learn-feature-icon feature-interview"><svg viewBox="0 0 24 24" fill="none"><path d="M4 19h16M6 16v-5m4 5V5m4 11v-8m4 8V3" /></svg></span><span><strong>Interview skills</strong><small>From basics to advanced</small></span></div>
        <span className="learn-feature-meta">SQLite · Browser based · Free to explore</span>
      </div>

      <section className="learn-curriculum" aria-labelledby="curriculum-title">
        <div className="learn-section-heading"><div><p className="eyebrow">15 FOCUSED LESSONS <i /> ABOUT {Math.round(totalMinutes / 60)} HOURS</p><h2 id="curriculum-title">Your learning path.</h2></div><p>Follow the path in order, or jump to a concept you want to strengthen.</p></div>
        <ol className="learn-module-list">
          {courseModules.map((module) => (
            <li key={module.id}>
              <a className="learn-module-card" href={`/learn/${module.lesson_id}`}>
                <span className="learn-module-number">{String(module.order).padStart(2, "0")}</span>
                <span className={`learn-module-icon learn-module-icon-${(module.order - 1) % 6 + 1}`}><ModuleIcon order={module.order} /></span>
                <span className="learn-module-copy"><strong>{module.title}</strong><span>{module.description}</span></span>
                <span className="learn-module-time">{module.estimated_minutes} min</span>
                <span className="learn-module-action">{module.order === 1 ? "Start" : "Open"}<ArrowIcon /></span>
              </a>
            </li>
          ))}
        </ol>
      </section>
      <footer className="learn-footer"><span>Examples run on Querio's browser-based SQLite practice dataset.</span><a href="/practice">Practice SQL questions <ArrowIcon /></a></footer>
    </main>
  );
}
