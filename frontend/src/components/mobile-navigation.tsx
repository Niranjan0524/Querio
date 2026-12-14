import { ThemeToggle } from "@/components/theme-toggle";
import { FeedbackLauncher } from "@/components/feedback-launcher";
import { AccountActions } from "@/features/account/account-actions";

export function MobileNavigation() {
  return (
    <details className="mobile-navigation">
      <summary aria-label="Navigation menu" className="mobile-navigation-trigger">
        <span aria-hidden="true" className="mobile-navigation-trigger-icon"><i /><i /><i /></span>
        <span className="sr-only">Menu</span>
      </summary>
      <nav aria-label="Mobile navigation" className="mobile-navigation-panel">
        <p className="mobile-navigation-label">EXPLORE QUERIO</p>
        <a href="/learn"><span className="mobile-navigation-glyph"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 5.5A2.5 2.5 0 0 1 5.5 3H12v17H5.5A2.5 2.5 0 0 0 3 22zM21 5.5A2.5 2.5 0 0 0 18.5 3H12v17h6.5a2.5 2.5 0 0 1 2.5 2z"/></svg></span><span><strong>Learn SQL</strong><small>Follow the complete learning path</small></span><b aria-hidden="true">↗</b></a>
        <a href="/practice"><span className="mobile-navigation-glyph"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m8 8-4 4 4 4m8-8 4 4-4 4m-2-12-4 16"/></svg></span><span><strong>Practice questions</strong><small>Build confidence with real challenges</small></span><b aria-hidden="true">↗</b></a>
        <a href="/sql-compiler"><span className="mobile-navigation-glyph"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m8 8-4 4 4 4m8-8 4 4-4 4m-2-12-4 16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg></span><span><strong>SQL compiler</strong><small>Run SQL online for free</small></span><b aria-hidden="true">↗</b></a>
        <a href="/dashboard"><span className="mobile-navigation-glyph"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 20v-6M10 20V9M16 20V4M22 20H2"/></svg></span><span><strong>Your progress</strong><small>Review activity saved on this device</small></span><b aria-hidden="true">↗</b></a>
        <FeedbackLauncher compact />
        <div className="mobile-navigation-footer"><AccountActions /><ThemeToggle /></div>
      </nav>
    </details>
  );
}
