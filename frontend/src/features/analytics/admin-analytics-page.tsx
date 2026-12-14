"use client";

import { useEffect, useState } from "react";
import { LoadingState } from "@/components/loading-state";
import { ThemeToggle } from "@/components/theme-toggle";
import { FeedbackLauncher } from "@/components/feedback-launcher";
import { LearnNavLink } from "@/components/learn-nav-link";
import { MobileNavigation } from "@/components/mobile-navigation";
import { AccountActions, Brand } from "@/features/account/account-actions";
import { accountRequest, useAuth } from "@/features/account/auth-context";

interface AnalyticsOverview {
  page_views: number;
  unique_visitors: number;
  anonymous_visitors: number;
  queries_run: number;
  solved_submissions: number;
  unique_solvers: number;
  solve_time_seconds: number;
  registered_accounts: number;
  days: number;
}

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

export function AdminAnalyticsPage() {
  const { user, loading } = useAuth();
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "admin") {
      setFetching(false);
      return;
    }
    let cancelled = false;
    void accountRequest<AnalyticsOverview>("/api/v1/admin/analytics")
      .then((data) => { if (!cancelled) setOverview(data); })
      .catch((cause: unknown) => { if (!cancelled) setError(cause instanceof Error ? cause.message : "Unable to load analytics."); })
      .finally(() => { if (!cancelled) setFetching(false); });
    return () => { cancelled = true; };
  }, [loading, user]);

  const cards = overview ? [
    ["Unique visitors", overview.unique_visitors.toLocaleString()],
    ["Anonymous browsers", overview.anonymous_visitors.toLocaleString()],
    ["Registered accounts", overview.registered_accounts.toLocaleString()],
    ["Queries run", overview.queries_run.toLocaleString()],
    ["Successful solves", overview.solved_submissions.toLocaleString()],
    ["Unique solvers", overview.unique_solvers.toLocaleString()],
    ["Solve time recorded", formatDuration(overview.solve_time_seconds)],
    ["Page views", overview.page_views.toLocaleString()],
  ] : [];

  return <main className="page-shell admin-analytics-page">
    <nav className="topbar" aria-label="Admin navigation">
      <Brand />
      <div className="topbar-actions"><a className="nav-note" href="/practice">Browse questions</a><LearnNavLink /><AccountActions /><FeedbackLauncher /><ThemeToggle /></div><MobileNavigation />
    </nav>
    <header className="admin-analytics-heading">
      <div><p className="eyebrow">ADMIN · PRODUCT ANALYTICS</p><h1>Querio activity</h1><p>Usage over the last 30 days, with all-time registered accounts.</p></div>
      <a className="primary-link" href="/practice">Back to practice <span aria-hidden="true">↗</span></a>
    </header>
    {loading || fetching ? <LoadingState description="Fetching your 30-day product snapshot." title="Loading analytics" variant="panel" />
      : !user ? <p className="admin-analytics-state">Sign in with an administrator account to view this page.</p>
        : user.role !== "admin" ? <p className="admin-analytics-state">This page is available to administrators only.</p>
          : error ? <p className="admin-analytics-state admin-analytics-error" role="alert">{error}</p>
            : overview ? <>
              <section aria-label="Analytics summary" className="admin-analytics-grid">
                {cards.map(([label, value]) => <article className="admin-analytics-card" key={label}><span>{label}</span><strong>{value}</strong></article>)}
              </section>
              <p className="admin-analytics-note">Unique visitor counts are based on browser analytics. A person using multiple browsers may be counted more than once. Solve time is approximate active time on a question and includes only successful solves.</p>
            </> : null}
    <footer><a className="footer-brand" href="/">querio<span>.</span></a><span>Analytics are enabled by default; SQL text and results are never collected.</span><a className="back-top" href="/practice">Practice questions</a></footer>
  </main>;
}
