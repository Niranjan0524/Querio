"use client";

import { useEffect, useRef, useState } from "react";

interface SectionNavigationProps {
  sections: { id: string; title: string }[];
  mode: "desktop" | "mobile";
}

function getStickyObstructionBottom(): number {
  const stickySelectors = [".learn-topbar", ".learn-mobile-section-index"];
  let maxBottom = 0;
  for (const selector of stickySelectors) {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element || element.getClientRects().length === 0) continue;
    const rect = element.getBoundingClientRect();
    // Only count sticky elements currently docked near the top of the viewport.
    if (rect.height > 0 && rect.top >= -1 && rect.top < 160) {
      maxBottom = Math.max(maxBottom, rect.bottom);
    }
  }
  return maxBottom;
}

export function LearnSectionNavigation({ sections, mode }: SectionNavigationProps) {
  const sectionKey = sections.map(({ id, title }) => `${id}:${title}`).join("|");
  const [activeSection, setActiveSection] = useState({ key: sectionKey, id: sections[0]?.id ?? "" });
  const [scrollProgress, setScrollProgress] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const activeId = activeSection.key === sectionKey ? activeSection.id : sections[0]?.id ?? "";
  const navigationRef = useRef<HTMLElement>(null);
  const clickLockRef = useRef<{ id: string; expiresAt: number } | null>(null);
  const sectionsRef = useRef(sections);
  sectionsRef.current = sections;

  useEffect(() => {
    if (!sectionsRef.current.length) return;

    clickLockRef.current = null;
    setActiveSection({ key: sectionKey, id: sectionsRef.current[0]?.id ?? "" });

    const updateActiveSection = () => {
      const navigation = navigationRef.current;
      if (!navigation || navigation.getClientRects().length === 0) return;

      const currentSections = sectionsRef.current;
      if (!currentSections.length) return;

      const scroller = document.scrollingElement ?? document.documentElement;
      const scrollTop = Math.max(window.scrollY || 0, scroller.scrollTop || 0);
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
      const scrollHeight = Math.max(scroller.scrollHeight, document.documentElement.scrollHeight);
      const maxScroll = Math.max(0, scrollHeight - viewportHeight);

      const nextProgress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;
      setScrollProgress((prev) => (Math.abs(prev - nextProgress) < 0.005 ? prev : nextProgress));
      setShowBackToTop(scrollTop > 260);

      const lock = clickLockRef.current;
      if (lock) {
        if (performance.now() < lock.expiresAt) {
          setActiveSection((active) => (
            active.key === sectionKey && active.id === lock.id
              ? active
              : { key: sectionKey, id: lock.id }
          ));
          return;
        }
        clickLockRef.current = null;
      }

      // Resolve section elements live so hydration, Fast Refresh, or DOM
      // updates never leave stale detached nodes returning top === 0.
      const liveItems = currentSections
        .map((section) => {
          const element = document.getElementById(section.id);
          if (!element || !element.isConnected || element.getClientRects().length === 0) return null;
          const heading = element.querySelector("h2") ?? element;
          if (!heading.isConnected || heading.getClientRects().length === 0) return null;
          const rect = heading.getBoundingClientRect();
          if (rect.width === 0 && rect.height === 0) return null;
          return { id: section.id, top: rect.top };
        })
        .filter((item): item is { id: string; top: number } => item !== null);
      if (!liveItems.length) return;

      const stickyBottom = Math.min(getStickyObstructionBottom(), 220);
      const readingOffset = Math.min(Math.max(viewportHeight * 0.28, 140), 260);
      const activationLine = Math.max(stickyBottom + 24, readingOffset);

      let currentId = liveItems[0].id;
      for (const item of liveItems) {
        if (item.top <= activationLine) {
          currentId = item.id;
        } else {
          break;
        }
      }

      // When scrolled to the very bottom, activate the final visible heading
      // even if the remaining content is too short to reach activationLine.
      const lastTop = liveItems[liveItems.length - 1].top;
      if (
        scrollTop > 2 &&
        maxScroll > 40 &&
        scrollTop >= maxScroll - 4 &&
        lastTop < viewportHeight * 0.75
      ) {
        currentId = liveItems[liveItems.length - 1].id;
      }

      setActiveSection((active) => (
        active.key === sectionKey && active.id === currentId
          ? active
          : { key: sectionKey, id: currentId }
      ));
    };

    let frameId = 0;
    const scheduleUpdate = () => {
      if (frameId) return;
      frameId = window.requestAnimationFrame(() => {
        frameId = 0;
        updateActiveSection();
      });
    };

    const clearClickLockAndUpdate = () => {
      if (clickLockRef.current) {
        clickLockRef.current = null;
        scheduleUpdate();
      }
    };

    const resizeObserver = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(scheduleUpdate)
      : null;
    resizeObserver?.observe(document.body);

    const restoreTimer = window.setTimeout(scheduleUpdate, 120);
    updateActiveSection();

    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    document.addEventListener("scroll", scheduleUpdate, { passive: true, capture: true });
    window.addEventListener("resize", scheduleUpdate);
    window.visualViewport?.addEventListener("resize", scheduleUpdate);
    window.addEventListener("pageshow", scheduleUpdate);
    window.addEventListener("hashchange", scheduleUpdate);
    window.addEventListener("wheel", clearClickLockAndUpdate, { passive: true });
    window.addEventListener("touchstart", clearClickLockAndUpdate, { passive: true });
    window.addEventListener("keydown", clearClickLockAndUpdate);

    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      window.clearTimeout(restoreTimer);
      resizeObserver?.disconnect();
      window.removeEventListener("scroll", scheduleUpdate);
      document.removeEventListener("scroll", scheduleUpdate, true);
      window.removeEventListener("resize", scheduleUpdate);
      window.visualViewport?.removeEventListener("resize", scheduleUpdate);
      window.removeEventListener("pageshow", scheduleUpdate);
      window.removeEventListener("hashchange", scheduleUpdate);
      window.removeEventListener("wheel", clearClickLockAndUpdate);
      window.removeEventListener("touchstart", clearClickLockAndUpdate);
      window.removeEventListener("keydown", clearClickLockAndUpdate);
    };
  }, [sectionKey]);

  useEffect(() => {
    const navigation = navigationRef.current;
    if (!navigation || navigation.getClientRects().length === 0) return;
    const activeLink = [...navigation.querySelectorAll<HTMLAnchorElement>("a")]
      .find((link) => link.hash === `#${activeId}`);
    if (!activeLink) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior: ScrollBehavior = reducedMotion ? "auto" : "smooth";
    const navigationBox = navigation.getBoundingClientRect();
    const linkBox = activeLink.getBoundingClientRect();

    if (mode === "desktop") {
      if (linkBox.top < navigationBox.top + 8) {
        navigation.scrollBy({ top: linkBox.top - navigationBox.top - 12, behavior });
      } else if (linkBox.bottom > navigationBox.bottom - 8) {
        navigation.scrollBy({ top: linkBox.bottom - navigationBox.bottom + 12, behavior });
      }
    } else {
      if (linkBox.left < navigationBox.left + 8) {
        navigation.scrollBy({ left: linkBox.left - navigationBox.left - 12, behavior });
      } else if (linkBox.right > navigationBox.right - 8) {
        navigation.scrollBy({ left: linkBox.right - navigationBox.right + 12, behavior });
      }
    }
  }, [activeId, mode]);

  const activeIndex = Math.max(0, sections.findIndex((section) => section.id === activeId));
  const counterLabel = `${String(activeIndex + 1).padStart(2, "0")} / ${String(sections.length).padStart(2, "0")}`;

  const handleLinkClick = (sectionId: string) => {
    clickLockRef.current = { id: sectionId, expiresAt: performance.now() + 850 };
    setActiveSection({ key: sectionKey, id: sectionId });
  };

  const handleBackToTop = () => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const firstId = sections[0]?.id ?? "";
    if (firstId) {
      clickLockRef.current = { id: firstId, expiresAt: performance.now() + 850 };
      setActiveSection({ key: sectionKey, id: firstId });
    }
    window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
  };

  const links = sections.map((section) => (
    <a
      aria-current={section.id === activeId ? "location" : undefined}
      className="learn-section-link"
      href={`#${section.id}`}
      key={section.id}
      onClick={() => handleLinkClick(section.id)}
    >
      {section.title}
    </a>
  ));

  return mode === "desktop" ? (
    <aside className="learn-section-index" aria-label="On this page" ref={navigationRef}>
      <div className="learn-section-index-head">
        <p>ON THIS PAGE</p>
        <span className="learn-section-counter" aria-hidden="true">{counterLabel}</span>
      </div>
      <div className="learn-section-progress" aria-hidden="true">
        <span style={{ transform: `scaleX(${scrollProgress})` }} />
      </div>
      <div className="learn-section-links">{links}</div>
      {showBackToTop && (
        <button className="learn-section-top" onClick={handleBackToTop} type="button">
          <span aria-hidden="true">↑</span> Back to top
        </button>
      )}
    </aside>
  ) : (
    <nav className="learn-mobile-section-index" aria-label="On this page" ref={navigationRef}>
      <span>ON THIS PAGE</span>
      {links}
    </nav>
  );
}
