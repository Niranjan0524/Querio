export default function HomePage() {
  return (
    <main className="page-shell">
      <nav className="topbar" aria-label="Main navigation">
        <a className="brand" href="/">querio<span>.</span></a>
        <span className="nav-note">SQL practice for interviews</span>
      </nav>
      <section className="hero" aria-labelledby="welcome-title">
        <p className="eyebrow">Your practice space</p>
        <h1 id="welcome-title">Get comfortable<br />with the query.</h1>
        <p className="intro">
          Work through practical SQL problems using a real relational dataset.
          Your workspace is being set up.
        </p>
        <div className="status-card">
          <span className="status-dot" aria-hidden="true" />
          <div>
            <strong>Querio is ready to grow</strong>
            <p>The database browser and practice questions are coming next.</p>
          </div>
        </div>
      </section>
      <footer>Practice runs locally in your browser. Your progress stays yours.</footer>
    </main>
  );
}
