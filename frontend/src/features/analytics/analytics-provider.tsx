"use client";

import posthog from "posthog-js";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/features/account/auth-context";

const CONSENT_KEY = "querio-analytics-consent";
const PROJECT_TOKEN = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const API_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

export function AnalyticsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const [consent, setConsent] = useState<"unknown" | "granted" | "denied">("unknown");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const initialized = useRef(false);
  const currentUserId = useRef<number | null>(null);
  const userRef = useRef(user);
  const pathnameRef = useRef(pathname);
  const lastTrackedPath = useRef<string | null>(null);
  userRef.current = user;
  pathnameRef.current = pathname;

  useEffect(() => {
    const saved = window.localStorage.getItem(CONSENT_KEY);
    setConsent(saved === "granted" || saved === "denied" ? saved : "unknown");
  }, []);

  useEffect(() => {
    if (consent === "unknown" || !PROJECT_TOKEN) return;
    if (consent === "denied") {
      if (initialized.current) posthog.opt_out_capturing();
      return;
    }
    if (!initialized.current) {
      initialized.current = true;
      posthog.init(PROJECT_TOKEN, {
        api_host: API_HOST,
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        person_profiles: "identified_only",
        persistence: "localStorage+cookie",
        loaded: (client) => {
          const currentUser = userRef.current;
          if (currentUser) {
            client.identify(`querio-user-${currentUser.id}`);
            currentUserId.current = currentUser.id;
          }
          const currentPath = pathnameRef.current;
          if (currentPath) {
            client.capture("page_view", { path: currentPath, is_authenticated: Boolean(currentUser) });
            lastTrackedPath.current = currentPath;
          }
        },
      });
    }
    posthog.opt_in_capturing();
  }, [consent]);

  useEffect(() => {
    if (consent !== "granted" || !initialized.current || !posthog.__loaded) return;
    if (user) {
      if (currentUserId.current !== user.id) {
        posthog.identify(`querio-user-${user.id}`);
        currentUserId.current = user.id;
      }
    } else if (currentUserId.current !== null) {
      posthog.reset();
      currentUserId.current = null;
    }
  }, [consent, user]);

  useEffect(() => {
    if (consent === "granted" && initialized.current && posthog.__loaded && pathname) {
      if (lastTrackedPath.current === pathname) return;
      posthog.capture("page_view", { path: pathname, is_authenticated: Boolean(user) });
      lastTrackedPath.current = pathname;
    }
  }, [consent, pathname, user]);

  const chooseConsent = useCallback((next: "granted" | "denied") => {
    window.localStorage.setItem(CONSENT_KEY, next);
    setConsent(next);
    setSettingsOpen(false);
  }, []);

  return <>
    {children}
    {consent === "unknown" || settingsOpen ? <aside aria-label="Analytics privacy settings" className="analytics-consent">
      <div className="analytics-consent-copy">
        <strong>Help us improve Querio</strong>
        <p>Allow anonymous usage analytics, such as pages visited and questions solved. We never collect your SQL text or query results.</p>
      </div>
      <div className="analytics-consent-actions">
        <button onClick={() => chooseConsent("denied")} type="button">Decline</button>
        <button className="analytics-consent-accept" onClick={() => chooseConsent("granted")} type="button">Allow analytics</button>
      </div>
    </aside> : <button className="analytics-privacy-link" onClick={() => setSettingsOpen(true)} type="button">Privacy settings</button>}
    {consent === "granted" && !PROJECT_TOKEN && <span className="sr-only" role="status">Analytics are not configured.</span>}
  </>;
}
