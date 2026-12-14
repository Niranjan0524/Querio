import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LearnNavLink } from "@/components/learn-nav-link";
import { ThemeToggle } from "@/components/theme-toggle";
import { FeedbackLauncher } from "@/components/feedback-launcher";
import { MobileNavigation } from "@/components/mobile-navigation";
import { LearnSectionNavigation } from "@/components/learn-section-navigation";
import { LearnCourseIndex } from "@/components/learn-course-index";
import syntaxStyles from "./learn-syntax.module.css";
import { LearnSqlResult } from "@/components/learn-sql-result";
import { CopySqlButton } from "@/components/copy-sql-button";
import { courseModules, getLesson, type LessonBlock } from "@/lib/learning-content";
import { getPracticeTopicSlug, getPracticeTopicsForLesson } from "@/lib/learning-practice-links";
import { pageMetadata, siteOrigin } from "@/lib/site-metadata";
import { JsonLd } from "@/components/json-ld";

export function generateStaticParams() {
  return courseModules.map((module) => ({ lessonId: module.lesson_id }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ lessonId: string }> }): Promise<Metadata> {
  const { lessonId } = await params;
  const lesson = await getLesson(lessonId);
  return lesson ? pageMetadata(`/learn/${lessonId}`, `${lesson.title}: SQL Lesson`, lesson.summary) : {};
}

function inlineContent(content: string, returnTo: string) {
  const pattern = /(\[[^\]]+\]\(\/learn\/glossary\/[^)]+\)|`[^`]+`|\*\*[^*]+\*\*)/g;
  return content.split(pattern).filter(Boolean).map((part, index) => {
    const link = part.match(/^\[([^\]]+)\]\((\/learn\/glossary\/[^)]+)\)$/);
    if (link) return <a className="learn-glossary-link" href={`${link[2]}?returnTo=${encodeURIComponent(returnTo)}`} key={index}>{link[1]}</a>;
    if (part.startsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
    if (part.startsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    return part;
  });
}

const SQL_KEYWORDS = new Set([
  "SELECT", "FROM", "WHERE", "ORDER", "BY", "GROUP", "HAVING", "JOIN", "LEFT", "RIGHT", "INNER", "OUTER", "FULL", "CROSS", "ON", "AS", "AND", "OR", "NOT", "IN", "IS", "NULL", "BETWEEN", "LIKE", "GLOB", "LIMIT", "OFFSET", "UNION", "ALL", "DISTINCT", "WITH", "RECURSIVE", "OVER", "PARTITION", "ROWS", "RANGE", "CURRENT", "UNBOUNDED", "PRECEDING", "FOLLOWING", "ASC", "DESC", "CASE", "WHEN", "THEN", "ELSE", "END", "INSERT", "INTO", "VALUES", "UPDATE", "SET", "DELETE", "CREATE", "TABLE", "DROP", "ALTER", "ADD", "PRIMARY", "KEY", "FOREIGN", "REFERENCES", "CHECK", "UNIQUE", "DEFAULT", "CONSTRAINT", "BEGIN", "TRANSACTION", "COMMIT", "ROLLBACK", "EXPLAIN", "QUERY", "PLAN", "PRAGMA",
]);

const SQL_FUNCTIONS = new Set([
  "COUNT", "SUM", "AVG", "MIN", "MAX", "ROUND", "COALESCE", "IFNULL", "NULLIF", "DATE", "DATETIME", "STRFTIME", "JULIANDAY", "CAST", "SUBSTR", "LOWER", "UPPER", "LENGTH", "ROW_NUMBER", "RANK", "DENSE_RANK", "LAG", "LEAD", "FIRST_VALUE", "LAST_VALUE", "ABS",
]);

function SqlCode({ query }: { query: string }) {
  const tokens: React.ReactNode[] = [];
  const expression = /--[^\n]*|'(?:''|[^'])*'|"(?:""|[^"])*"|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][\w$]*\b/g;
  let previousIndex = 0;

  for (const match of query.matchAll(expression)) {
    const token = match[0];
    const index = match.index ?? 0;
    if (index > previousIndex) tokens.push(query.slice(previousIndex, index));
    const upper = token.toLocaleUpperCase();
    const nextCharacter = query.slice(index + token.length).match(/^\s*(.)/)?.[1];
    const kind = token.startsWith("--") ? "comment"
      : token.startsWith("'") ? "string"
      : token.startsWith('"') ? "identifier"
      : /^\d/.test(token) ? "number"
      : SQL_FUNCTIONS.has(upper) && nextCharacter === "(" ? "function"
      : SQL_KEYWORDS.has(upper) ? "keyword"
      : "identifier";
    tokens.push(<span className={`learn-sql-${kind}`} key={`token-${index}`}>{token}</span>);
    previousIndex = index + token.length;
  }
  if (previousIndex < query.length) tokens.push(query.slice(previousIndex));

  return <pre className="learn-sql-code"><code>{tokens}</code></pre>;
}

function LessonBlockView({ block, returnTo }: { block: LessonBlock; returnTo: string }) {
  if (block.type === "markdown" && block.content) return <p className="learn-prose">{inlineContent(block.content, returnTo)}</p>;
  if (block.type === "syntax" && block.syntax) return (
    <div className={syntaxStyles.card}>
      <div className={syntaxStyles.heading}><div><span className="learn-example-kicker">SYNTAX</span><h3>{block.title ?? "General form"}</h3></div><div className="learn-example-tools"><span className="learn-example-dialect">{block.dialect ?? "SQLite"}</span><CopySqlButton query={block.syntax} /></div></div>
      <SqlCode query={block.syntax} />
      {block.explanation && <p className={syntaxStyles.explanation}>{inlineContent(block.explanation, returnTo)}</p>}
    </div>
  );
  if ((block.type === "callout" || block.type === "exercise") && (block.content || block.prompt)) {
    const content = block.content ?? block.prompt ?? "";
    return <aside className={`learn-callout learn-callout-${block.tone ?? "exercise"}`}><strong>{block.title ?? (block.type === "exercise" ? "Try it" : "A useful note")}</strong><p>{inlineContent(content, returnTo)}</p>{block.hints?.length ? <details><summary>Show a hint</summary><ul>{block.hints.map((hint) => <li key={hint}>{inlineContent(hint, returnTo)}</li>)}</ul></details> : null}</aside>;
  }
  if (block.type === "sql_example" && block.query) return (
    <div className="learn-example"><div className="learn-example-heading"><div><span className="learn-example-kicker">EXAMPLE</span><h3>{block.title}</h3></div><div className="learn-example-tools"><span className="learn-example-dialect">{block.dialect ?? "SQLite"}</span><CopySqlButton query={block.query} /></div></div><SqlCode query={block.query} />{block.explanation && <p className="learn-example-explanation">{inlineContent(block.explanation, returnTo)}</p>}<LearnSqlResult query={block.query} runnable={Boolean(block.dataset_version && block.tables?.length)} initialResult={block.output} /></div>
  );
  if (block.type === "sql_reference" && block.statement) return (
    <div className="learn-example"><div className="learn-example-heading"><div><span className="learn-example-kicker">SQL REFERENCE · DISPLAY ONLY</span><h3>{block.title}</h3></div><div className="learn-example-tools"><span className="learn-example-dialect">{block.dialect ?? "SQLite"}</span><CopySqlButton query={block.statement} /></div></div><SqlCode query={block.statement} />{block.effect && <p className="learn-example-explanation">{inlineContent(block.effect, returnTo)}</p>}</div>
  );
  return null;
}

export default async function LessonPage({ params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  const lesson = await getLesson(lessonId);
  if (!lesson) notFound();
  const currentIndex = courseModules.findIndex((module) => module.lesson_id === lessonId);
  const previous = courseModules[currentIndex - 1];
  const next = courseModules[currentIndex + 1];
  const practiceTopics = getPracticeTopicsForLesson(lessonId);

  return (
    <main className="learn-page learn-reader-page">
      <nav className="topbar learn-topbar" aria-label="Main navigation"><a className="brand" href="/" aria-label="Querio home"><span className="brand-mark" aria-hidden="true">q</span><span>querio</span></a><div className="topbar-actions"><a className="nav-note" href="/practice">Practice questions</a><LearnNavLink active /><FeedbackLauncher /><ThemeToggle defaultTheme="light" /></div><MobileNavigation /></nav>
      <div className="learn-reader-layout">
        <LearnCourseIndex currentLessonId={lessonId} modules={courseModules} />
        <article className="learn-lesson">
          <JsonLd data={{
            "@context": "https://schema.org",
            "@type": "Article",
            headline: lesson.title,
            description: lesson.summary,
            inLanguage: "en",
            mainEntityOfPage: new URL(`/learn/${lessonId}`, siteOrigin).toString(),
            publisher: { "@type": "Organization", name: "Querio" },
          }} />
          <JsonLd data={{
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Learn SQL", item: new URL("/learn", siteOrigin).toString() },
              { "@type": "ListItem", position: 2, name: `Lesson ${String(currentIndex + 1).padStart(2, "0")}` },
            ],
          }} />
          <div className="learn-breadcrumb"><a href="/learn">Learn SQL</a><span aria-hidden="true">/</span><span>Lesson {String(currentIndex + 1).padStart(2, "0")}</span></div>
          <LearnSectionNavigation key={lessonId} mode="mobile" sections={lesson.sections.map(({ id, title }) => ({ id, title }))} />
          <header className="learn-lesson-header"><p className="eyebrow">LESSON {String(currentIndex + 1).padStart(2, "0")} <i /> {courseModules[currentIndex].estimated_minutes} MIN</p><h1>{lesson.title}</h1><p>{lesson.summary}</p></header>
          <section className="learn-goals"><h2>What you’ll learn</h2><ul>{lesson.learning_goals.map((goal) => <li key={goal}><span aria-hidden="true">✓</span>{goal}</li>)}</ul></section>
          <div className="learn-lesson-sections">{lesson.sections.map((section) => <section className="learn-lesson-section" id={section.id} key={section.id}><h2>{section.title}</h2>{section.blocks.map((block, index) => <LessonBlockView block={block} returnTo={`/learn/${lessonId}#${section.id}`} key={`${section.id}-${index}`} />)}</section>)}</div>
          <section className="learn-practice-bridge" aria-labelledby="learn-practice-title">
            <div className="learn-practice-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M5 19.5 19 5m0 0h-8m8 0v8M6 6h5M6 6v5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
            <div className="learn-practice-copy"><p className="eyebrow">PUT IT INTO PRACTICE</p><h2 id="learn-practice-title">Ready to use what you learned?</h2><p>Try a related SQL challenge against the same practice dataset.</p></div>
            <div className="learn-practice-links">{practiceTopics.length ? practiceTopics.map((topic) => <a className="learn-practice-link" href={`/practice/topic/${encodeURIComponent(getPracticeTopicSlug(topic))}?fromLesson=${encodeURIComponent(lessonId)}`} key={topic}>{topic}<span aria-hidden="true">↗</span></a>) : <a className="learn-practice-link" href={`/practice?fromLesson=${encodeURIComponent(lessonId)}`}>Browse SQL practice<span aria-hidden="true">↗</span></a>}</div>
          </section>
          <nav className="learn-lesson-pagination" aria-label="Lesson navigation">{previous ? <a href={`/learn/${previous.lesson_id}`}><span>← Previous lesson</span><strong>{previous.title}</strong></a> : <span />}{next ? <a className="learn-next-lesson" href={`/learn/${next.lesson_id}`}><span>Next lesson →</span><strong>{next.title}</strong></a> : <a className="learn-next-lesson" href="/practice"><span>Course complete →</span><strong>Practice interview questions</strong></a>}</nav>
        </article>
        <LearnSectionNavigation key={lessonId} mode="desktop" sections={lesson.sections.map(({ id, title }) => ({ id, title }))} />
      </div>
    </main>
  );
}
