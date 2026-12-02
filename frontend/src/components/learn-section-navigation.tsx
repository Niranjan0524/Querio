"use client";

import { useEffect, useRef, useState } from "react";

interface SectionNavigationProps {
  sections: { id: string; title: string }[];
}

export function LearnSectionNavigation({ sections }: SectionNavigationProps) {
  const [activeId, setActiveId] = useState(sections[0]?.id ?? "");
  const desktopRef = useRef<HTMLElement>(null);
  const mobileRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!sections.length) return;
    const targets = sections
      .map((section) => document.getElementById(section.id))
      .filter((section): section is HTMLElement => section !== null);
    if (!targets.length) return;

    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]) setActiveId(visible[0].target.id);
    }, { rootMargin: "-16% 0px -68% 0px", threshold: 0 });
    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, [sections]);

  useEffect(() => {
    [desktopRef.current, mobileRef.current].forEach((navigation) => {
      const activeLink = [...(navigation?.querySelectorAll<HTMLAnchorElement>("a") ?? [])]
        .find((link) => link.hash === `#${activeId}`);
      activeLink?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    });
  }, [activeId]);

  const links = sections.map((section) => (
    <a
      aria-current={section.id === activeId ? "location" : undefined}
      className="learn-section-link"
      href={`#${section.id}`}
      key={section.id}
      onClick={() => setActiveId(section.id)}
    >
      {section.title}
    </a>
  ));

  return (
    <>
      <aside className="learn-section-index" aria-label="On this page" ref={desktopRef}>
        <p>ON THIS PAGE</p>
        {links}
      </aside>
      <nav className="learn-mobile-section-index" aria-label="On this page" ref={mobileRef}>
        <span>ON THIS PAGE</span>
        {links}
      </nav>
    </>
  );
}
