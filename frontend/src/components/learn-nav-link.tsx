interface LearnNavLinkProps {
  active?: boolean;
  workspace?: boolean;
}

export function LearnNavLink({ active = false, workspace = false }: LearnNavLinkProps) {
  return (
    <a
      aria-current={active ? "page" : undefined}
      aria-label="Learn SQL"
      className={workspace ? "learn-nav-link learn-nav-link-workspace" : "learn-nav-link nav-note"}
      href="/learn"
      title="Learn SQL"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
        <path d="M3.5 5.5c3.2-.8 6-.2 8.5 1.8v12c-2.5-2-5.3-2.6-8.5-1.8v-12Zm17 0c-3.2-.8-6-.2-8.5 1.8v12c2.5-2 5.3-2.6 8.5-1.8v-12Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
      <span>Learn</span>
    </a>
  );
}
