import { useEffect, useState, type ReactNode } from "react";

export type AppSection = "home" | "practice" | "learn" | "progress";
type SidebarLinkId = AppSection | "bookmarks" | "topics";

const LINKS: Array<{ id: SidebarLinkId; label: string; href: string; icon: ReactNode }> = [
  { id: "home", label: "Home", href: "/", icon: <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" /> },
  { id: "practice", label: "Practice", href: "/practice", icon: <><path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 4l-4 16" /></> },
  { id: "learn", label: "Learn", href: "/learn", icon: <><path d="M3 5.5A2.5 2.5 0 0 1 5.5 3H12v17H5.5A2.5 2.5 0 0 0 3 22z"/><path d="M21 5.5A2.5 2.5 0 0 0 18.5 3H12v17h6.5a2.5 2.5 0 0 1 2.5 2z"/></> },
  { id: "progress", label: "Progress", href: "/dashboard", icon: <><path d="M4 20v-6M10 20V9M16 20V4M22 20H2" /></> },
  { id: "bookmarks", label: "Bookmarks", href: "/dashboard#bookmarks", icon: <path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18l-6-4-6 4z" /> },
];
const PRACTICE_LINKS: Array<{ id: SidebarLinkId; label: string; href: string; icon: ReactNode }> = [
  LINKS[1],
  { id: "topics", label: "Topics", href: "/practice", icon: <><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></> },
  LINKS[3],
  LINKS[4],
];

export function CollapsibleSidebar({ active, open, onToggle }: { active: AppSection; open: boolean; onToggle: () => void }) {
  const [hash, setHash] = useState("");

  useEffect(() => {
    const syncHash = () => setHash(window.location.hash);
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const activeId = active === "progress" && hash === "#bookmarks" ? "bookmarks" : active === "progress" && hash === "#streak" ? "streak" : active;
  const links = active === "practice" ? PRACTICE_LINKS : LINKS;

  return <aside className={`app-sidebar${open ? "" : " is-collapsed"}`} id="primary-sidebar" aria-label="Main navigation">
    <div className="app-sidebar-brand-row">
      <a className="brand" href="/" aria-label="Querio home"><span className="brand-mark" aria-hidden="true">q</span><span>querio</span></a>
    </div>
    <nav className="app-sidebar-links" id="primary-sidebar-nav">
      {links.map((link) => {
        const isActive = activeId === link.id;
        return <a key={link.id} href={link.href} title={link.label} className={isActive ? "is-active" : undefined} aria-current={isActive ? active === link.id ? "page" : "location" : undefined}>
        <svg viewBox="0 0 24 24" aria-hidden="true">{link.icon}</svg><span>{link.label}</span>
      </a>;
      })}
      <a href="/dashboard#streak" title="Streak" className={activeId === "streak" ? "is-active" : undefined} aria-current={activeId === "streak" ? "location" : undefined}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22a7 7 0 0 0 7-7c0-3-2-5-4-7 0 3-2 4-2 4 0-5-3-8-5-10 0 5-3 7-3 12a7 7 0 0 0 7 8z"/><path d="M12 22a3 3 0 0 0 3-3c0-1.4-1-2.5-2-3.5 0 1.5-1 2-1 2s-1-2-2-2.5c0 1.5-1 2.5-1 4a3 3 0 0 0 3 3z"/></svg><span>Streak</span></a>
    </nav>
    <div className="app-sidebar-footer"><span>Practice SQL a little every day.</span></div>
    <button className="sidebar-edge-toggle" type="button" onClick={onToggle} aria-label={open ? "Collapse sidebar" : "Expand sidebar"} aria-expanded={open} aria-controls="primary-sidebar-nav" title={open ? "Collapse sidebar" : "Expand sidebar"}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={open ? "m14 5-7 7 7 7" : "m10 5 7 7-7 7"}/></svg></button>
  </aside>;
}

export function SidebarOpenButton({ onClick }: { onClick: () => void }) {
  return <button className="sidebar-open-button" type="button" onClick={onClick} aria-label="Open sidebar" title="Open sidebar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button>;
}
