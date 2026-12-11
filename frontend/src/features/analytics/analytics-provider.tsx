"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import type { PostHogInterface } from "posthog-js";
import { useAuth } from "@/features/account/auth-context";
import { attachAnalyticsClient } from "./analytics-client";

const PROJECT_TOKEN = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const API_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

export function AnalyticsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const initialized = useRef(false);
  const currentUserId = useRef<string | null>(null);
  const userRef = useRef(user);
  const pathnameRef = useRef(pathname);
  const lastTrackedPath = useRef<string | null>(null);
  const clientRef = useRef<PostHogInterface | null>(null);
  userRef.current = user;
  pathnameRef.current = pathname;

  useEffect(() => {
    if (!PROJECT_TOKEN) return;
    if (initialized.current) return;
    let cancelled = false;
    const initialize = () => {
      void import("posthog-js").then(({ default: posthog }) => {
        if (cancelled || initialized.current) return;
        initialized.current = true;
        clientRef.current = posthog;
        posthog.init(PROJECT_TOKEN, {
          api_host: API_HOST,
          autocapture: false,
          capture_pageview: false,
          capture_pageleave: false,
          person_profiles: "identified_only",
          persistence: "localStorage+cookie",
          loaded: (client) => {
            client.opt_in_capturing();
            attachAnalyticsClient(client);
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
      });
    };
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    let idleHandle: number | undefined;
    let timeoutHandle: number | undefined;
    if (idleWindow.requestIdleCallback) idleHandle = idleWindow.requestIdleCallback(initialize, { timeout: 1800 });
    else timeoutHandle = window.setTimeout(initialize, 900);
    return () => {
      cancelled = true;
      if (idleHandle !== undefined) idleWindow.cancelIdleCallback?.(idleHandle);
      if (timeoutHandle !== undefined) window.clearTimeout(timeoutHandle);
    };
  }, []);

  useEffect(() => {
    const posthog = clientRef.current;
    if (!initialized.current || !posthog?.__loaded) return;
    if (user) {
      if (currentUserId.current !== user.id) {
        posthog.identify(`querio-user-${user.id}`);
        currentUserId.current = user.id;
      }
    } else if (currentUserId.current !== null) {
      posthog.reset();
      currentUserId.current = null;
    }
  }, [user]);

  useEffect(() => {
    const posthog = clientRef.current;
    if (!initialized.current || !posthog?.__loaded || !pathname || lastTrackedPath.current === pathname) return;
    posthog.capture("page_view", { path: pathname, is_authenticated: Boolean(user) });
    lastTrackedPath.current = pathname;
  }, [pathname, user]);

  return <>{children}</>;
}
