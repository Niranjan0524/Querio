"use client";

import { useEffect, useRef, useState } from "react";

interface SectionNavigationProps {
  sections: { id: string; title: string }[];
  mode: "desktop" | "mobile";
}

export function LearnSectionNavigation({ sections, mode }: SectionNavigationProps) {
  const [activeId, setActiveId] = useState(sections[0]?.id ?? "");
  const navigationRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!sections.length) return;
    const targets = sections
      .map((section) => document.getElementById(section.id))
      .filter((section): section is HTMLElement => section !== null);
    if (!targets.length) return;

    let frame = 0;
    const updateActiveSection = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const activationLine = Math.max(125, window.innerHeight * 0.28);
        let current = targets[0];
        for (const target of targets) {
          if (target.getBoundingClientRect().top > activationLine) break;
          current = target;
        }
        setActiveId((active) => active === current.id ? active : current.id);
      });
    };

    // Hydration and browser scroll restoration can report stale geometry on
    // mount. Always begin at the first subtopic; real scroll events take over.
    setActiveId(targets[0].id);
    window.addEventListener("scroll", updateActiveSection, { passive: true });
    window.addEventListener("resize", updateActiveSection);
    return () => {
      window.removeEventListener("scroll", updateActiveSection);
      window.removeEventListener("resize", updateActiveSection);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [sections]);

  useEffect(() => {
    const navigation = navigationRef.current;
    const activeLink = [...(navigation?.querySelectorAll<HTMLAnchorElement>("a") ?? [])]
      .find((link) => link.hash === `#${activeId}`);
    if (!navigation || !activeLink) return;
    const navigationBox = navigation.getBoundingClientRect();
    const linkBox = activeLink.getBoundingClientRect();
    if (mode === "desktop") {
      if (linkBox.top < navigationBox.top) navigation.scrollBy({ top: linkBox.top - navigationBox.top - 8, behavior: "smooth" });
      else if (linkBox.bottom > navigationBox.bottom) navigation.scrollBy({ top: linkBox.bottom - navigationBox.bottom + 8, behavior: "smooth" });
    } else {
      if (linkBox.left < navigationBox.left) navigation.scrollBy({ left: linkBox.left - navigationBox.left - 8, behavior: "smooth" });
      else if (linkBox.right > navigationBox.right) navigation.scrollBy({ left: linkBox.right - navigationBox.right + 8, behavior: "smooth" });
    }
  }, [activeId, mode]);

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

  return mode === "desktop" ? (
    <aside className="learn-section-index" aria-label="On this page" ref={navigationRef}>
      <p>ON THIS PAGE</p>
      {links}
    </aside>
  ) : (
    <nav className="learn-mobile-section-index" aria-label="On this page" ref={navigationRef}>
      <span>ON THIS PAGE</span>
      {links}
    </nav>
  );
}
