"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

export function announceNavigationStart() {
  window.dispatchEvent(new Event("querio:navigation-start"));
}

export function NavigationLoadingIndicator() {
  const pathname = usePathname();
  const [loading, setLoading] = useState(false);
  const timeout = useRef<number | null>(null);
  const currentPathname = useRef(pathname);

  useEffect(() => {
    currentPathname.current = pathname;
  }, [pathname]);

  useEffect(() => {
    function start() {
      setLoading(true);
      if (timeout.current !== null) window.clearTimeout(timeout.current);
      timeout.current = window.setTimeout(() => setLoading(false), 10_000);
    }

    function onDocumentClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.hasAttribute("download")) return;
      const destination = new URL(link.href, window.location.href);
      if (destination.origin !== window.location.origin || destination.pathname === window.location.pathname) return;
      start();
    }

    function onPopState() {
      if (window.location.pathname === currentPathname.current) return;
      currentPathname.current = window.location.pathname;
      start();
    }

    document.addEventListener("click", onDocumentClick, true);
    window.addEventListener("querio:navigation-start", start);
    window.addEventListener("popstate", onPopState);
    return () => {
      document.removeEventListener("click", onDocumentClick, true);
      window.removeEventListener("querio:navigation-start", start);
      window.removeEventListener("popstate", onPopState);
      if (timeout.current !== null) window.clearTimeout(timeout.current);
    };
  }, []);

  useEffect(() => {
    setLoading(false);
    if (timeout.current !== null) window.clearTimeout(timeout.current);
  }, [pathname]);

  if (!loading) return null;
  return <div aria-label="Loading next page" className="navigation-progress" role="progressbar" />;
}
