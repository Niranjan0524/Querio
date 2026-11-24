import { ThemeToggle } from "@/components/theme-toggle";
import { SqlPlayground } from "@/features/practice/sql-playground";

export default function HomePage() {
  return (
    <main className="page-shell">
      <nav className="topbar" aria-label="Main navigation">
        <a className="brand" href="/" aria-label="Querio home">
          <span className="brand-mark" aria-hidden="true">q</span>
          <span>querio</span>
        </a>
        <div className="topbar-actions">
          <a className="nav-note" href="/practice">Browse questions</a>
          <ThemeToggle />
        </div>
      </nav>
      <section className="hero" aria-labelledby="welcome-title" id="top">
        <div className="hero-copy">
          <p className="eyebrow"><span className="status-dot" aria-hidden="true" /> Built for your next interview</p>
          <h1 id="welcome-title">Make SQL<br /><span>second nature.</span></h1>
          <p className="intro">
            Practice interview-style SQL against realistic relational datasets. Start with a sample query or choose a topic and solve a challenge.
          </p>
            <a className="primary-link" href="#practice">
            Try a sample query <span aria-hidden="true">↘</span>
          </a>
          <p className="privacy-note"><span aria-hidden="true">✳</span> Browser-first practice. Your work stays yours.</p>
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
        <SqlPlayground activeQuestion={null} />
      </section>

      <section className="home-practice-cta" aria-labelledby="practice-topics-title">
        <div><p className="eyebrow">Ready for a challenge?</p><h2 id="practice-topics-title">Practice SQL, topic by topic.</h2><p>Choose from 156 interview style prompts and check your answer as you go.</p></div>
        <a className="primary-link" href="/practice">Practice by topic <span aria-hidden="true">↗</span></a>
      </section>

      <section className="dataset-strip" id="dataset" aria-label="Practice dataset overview">
        <div className="dataset-heading">
          <p className="eyebrow">Your starting point</p>
          <h2>One database.<br />Plenty to explore.</h2>
        </div>
        <div className="dataset-details">
          <p className="dataset-description">A thoughtfully sized practice library drawn from the SQL Practice Lab sample database.</p>
          <div className="dataset-stats">
            <div><strong>15</strong><span>tables</span></div>
            <div><strong>2</strong><span>data groups</span></div>
            <div><strong>156</strong><span>reference questions</span></div>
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
