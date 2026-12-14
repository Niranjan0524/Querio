import { notFound } from "next/navigation";
import { LearnNavLink } from "@/components/learn-nav-link";
import { ThemeToggle } from "@/components/theme-toggle";
import { FeedbackLauncher } from "@/components/feedback-launcher";
import { MobileNavigation } from "@/components/mobile-navigation";
import { getGlossaryTerm, glossaryTerms } from "@/lib/learning-content";
import { pageMetadata } from "@/lib/site-metadata";

export async function generateMetadata({ params }: { params: Promise<{ termId: string }> }) {
  const { termId } = await params;
  const term = getGlossaryTerm(termId);
  return term ? pageMetadata(`/learn/glossary/${termId}`, `${term.term}: SQL Definition`, term.definition) : {};
}

export function generateStaticParams() {
  return glossaryTerms.map((term) => ({ termId: term.id }));
}

export const dynamicParams = false;

export default async function GlossaryPage({ params, searchParams }: { params: Promise<{ termId: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const [{ termId }, query] = await Promise.all([params, searchParams]);
  const term = getGlossaryTerm(termId);
  if (!term) notFound();
  const requestedReturnTo = query.returnTo;
  const returnTo = requestedReturnTo?.startsWith("/learn/") && !requestedReturnTo.startsWith("//") && !requestedReturnTo.includes("\\")
    ? requestedReturnTo
    : "/learn";
  const relatedReturnQuery = `?returnTo=${encodeURIComponent(returnTo)}`;
  return <main className="learn-page"><nav className="topbar learn-topbar" aria-label="Main navigation"><a className="brand" href="/" aria-label="Querio home"><span className="brand-mark" aria-hidden="true">q</span><span>querio</span></a><div className="topbar-actions"><LearnNavLink active /><FeedbackLauncher /><ThemeToggle defaultTheme="light" /></div><MobileNavigation /></nav><article className="learn-glossary-page"><a className="learn-back-link" href={returnTo}>← Back to lesson</a><p className="eyebrow">SQL GLOSSARY</p><h1>{term.term}</h1><p>{term.definition}</p>{term.related_terms.length > 0 && <div className="learn-related-terms"><span>Related concepts</span>{term.related_terms.map((related) => <a href={`/learn/glossary/${related}${relatedReturnQuery}`} key={related}>{getGlossaryTerm(related)?.term ?? related} <span aria-hidden="true">↗</span></a>)}</div>}<nav className="learn-glossary-next-steps" aria-label="Continue learning"><a href="/learn">Explore the guided SQL lessons</a><a href="/practice">Practice SQL questions in Querio</a></nav></article></main>;
}
