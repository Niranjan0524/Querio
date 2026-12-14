import { ThemeToggle } from "@/components/theme-toggle";
import { FeedbackLauncher } from "@/components/feedback-launcher";
import { MobileNavigation } from "@/components/mobile-navigation";
import { LearnNavLink } from "@/components/learn-nav-link";
import { AccountActions } from "@/features/account/account-actions";
import { SqlPlayground } from "@/features/practice/sql-playground";
import { LiveLearnerBadge } from "@/features/presence/live-learner-presence";
import { pageMetadata } from "@/lib/site-metadata";
import { getServerQuestionBank } from "@/lib/server-question-bank";

export const metadata = pageMetadata(
  "/",
  "Free SQL Practice Online & Interview Prep",
  "Learn SQL with guided lessons and practice interview questions online in Querio's free browser-based SQLite workspace. Start without an account.",
);

export default async function HomePage() {
  const questionCount = (await getServerQuestionBank()).question_count;
  return (
    <main className="page-shell">
      <nav className="topbar" aria-label="Main navigation">
        <a className="brand" href="/" aria-label="Querio home">
          <span className="brand-mark" aria-hidden="true">q</span>
          <span>querio</span>
        </a>
        <LiveLearnerBadge />
        <div className="topbar-actions">
          <a className="nav-note" href="/practice">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="m8 7-5 5 5 5m8-10 5 5-5 5m-2-14-4 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>Browse SQL practice questions</span>
          </a>
          <a className="nav-note" href="/sql-compiler"><span>SQL compiler</span></a>
          <LearnNavLink />
          <a className="nav-note" href="/dashboard">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M4 19v-5m5 5V9m5 10V5m5 14v-8M2 20h20" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>Progress</span>
          </a>
          <AccountActions />
          <FeedbackLauncher /><ThemeToggle />
        </div>
        <MobileNavigation />
      </nav>
      <section className="hero" aria-labelledby="welcome-title" id="top">
        <div className="hero-copy">
          <p className="eyebrow"><span className="status-dot" aria-hidden="true" /> Built for your next interview</p>
          <h1 id="welcome-title">Free SQL Practice<br /><span>for your next interview.</span></h1>
          <p className="intro">
            Practice SQL online with interview-style questions and realistic relational datasets. Try a sample query, explore free SQL lessons, or choose a topic and solve a challenge.
          </p>
          <div className="hero-actions">
            <a className="primary-link" href="/learn">Explore free SQL lessons <span aria-hidden="true">↗</span></a>
            <a className="secondary-link" href="#practice">Try a sample query <span aria-hidden="true">↘</span></a>
          </div>
          <section className="hero-start-note" aria-label="Start learning without an account">
            <span className="hero-start-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.6" /><path d="M3.5 9h17M7 6.8h.01M10 6.8h.01m1.5 6.2-2 2 2 2m3-4 2 2-2 2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
            <div className="hero-start-copy">
              <p className="hero-start-label">START RIGHT AWAY</p>
              <p className="hero-start-rotator" aria-hidden="true">
                <span className="hero-start-phrase">No login. No signup.</span>
                <span className="hero-start-phrase">Run SQL right here.</span>
                <span className="hero-start-phrase">Progress sync is optional.</span>
              </p>
              <p className="sr-only">No login or signup is needed. Learn and run SQL in your browser. Create an account only if you want to sync progress.</p>
              <p className="hero-start-detail">Learn and practice in your browser. Create an account only if you want progress synced.</p>
            </div>
          </section>
        </div>
        <div className="hero-art" aria-label="Preview of the Querio SQL workspace">
          <div className="editor-window">
            <div className="editor-topline">
              <div className="window-dots" aria-hidden="true"><i /><i /><i /></div>
              <span>practice.sql</span>
              <span className="editor-status">SQLite</span>
            </div>
            <div className="editor-body" aria-hidden="true">
              <div className="line-number">01</div><code><b>SELECT</b> name, city</code>
              <div className="line-number">02</div><code><b>FROM</b> customers</code>
              <div className="line-number">03</div><code><b>WHERE</b> credit_score <em>&gt;</em> <strong>700</strong>;</code>
              <div className="line-number">04</div><code className="comment">-- your next insight starts here</code>
            </div>
            <div className="editor-bottomline">
              <span><span className="status-dot" aria-hidden="true" /> Dataset ready</span>
              <span>15 tables</span>
            </div>
          </div>
          <div className="floating-note"><span>↗</span> Learn by doing</div>
        </div>
      </section>

      <section className="practice-section" id="practice" aria-labelledby="practice-title">
        <div className="practice-heading">
          <div><p className="eyebrow">Try it out</p><h2 id="practice-title">Run a sample query.</h2></div>
          <p>Explore the browser based SQLite workspace, then choose a topic when you are ready for a challenge.</p>
        </div>
        <SqlPlayground activeQuestion={null} deferUntilVisible />
      </section>

      <section className="dataset-strip" id="dataset" aria-label="Practice dataset overview">
        <div className="dataset-heading">
          <p className="eyebrow">Your starting point</p>
          <h2>One database.<br />Plenty to explore.</h2>
        </div>
        <div className="dataset-details">
          <p className="dataset-description">A thoughtfully sized practice library with topic collections and company-inspired SQL sets, all using the same sample database.</p>
          <div className="dataset-stats">
            <div><strong>15</strong><span>tables</span></div>
            <div><strong>2</strong><span>data groups</span></div>
            <div><strong>{questionCount}</strong><span>practice questions</span></div>
          </div>
          <div className="domain-tags"><span>Banking &amp; finance</span><span>Employees &amp; orders</span></div>
        </div>
      </section>

      <footer>
        <a className="footer-brand" href="#top">querio<span>.</span></a>
        <span>Practice at your pace. Keep control of your progress.</span>
        <a href="#top" className="back-top">Back to top ↑</a>
      </footer>
    </main>
  );
}
