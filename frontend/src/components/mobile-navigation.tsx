import { ThemeToggle } from "@/components/theme-toggle";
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
        <a href="/learn"><span className="mobile-navigation-glyph">01</span><span><strong>Learn SQL</strong><small>Follow the complete learning path</small></span><b aria-hidden="true">↗</b></a>
        <a href="/practice"><span className="mobile-navigation-glyph">02</span><span><strong>Practice questions</strong><small>Build confidence with real challenges</small></span><b aria-hidden="true">↗</b></a>
        <a href="/dashboard"><span className="mobile-navigation-glyph">03</span><span><strong>Your progress</strong><small>Review activity saved on this device</small></span><b aria-hidden="true">↗</b></a>
        <div className="mobile-navigation-footer"><AccountActions /><ThemeToggle /></div>
      </nav>
    </details>
  );
}
