"use client";

import posthog from "posthog-js";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useAuth } from "@/features/account/auth-context";

const PROJECT_TOKEN = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const API_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

export function AnalyticsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const initialized = useRef(false);
  const currentUserId = useRef<number | null>(null);
  const userRef = useRef(user);
  const pathnameRef = useRef(pathname);
  const lastTrackedPath = useRef<string | null>(null);
  userRef.current = user;
  pathnameRef.current = pathname;

  useEffect(() => {
    if (!PROJECT_TOKEN) return;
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
          client.opt_in_capturing();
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
    } else {
      posthog.opt_in_capturing();
    }
  }, []);

  useEffect(() => {
    if (!initialized.current || !posthog.__loaded) return;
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
    if (!initialized.current || !posthog.__loaded || !pathname || lastTrackedPath.current === pathname) return;
    posthog.capture("page_view", { path: pathname, is_authenticated: Boolean(user) });
    lastTrackedPath.current = pathname;
  }, [pathname, user]);

  return <>{children}</>;
}
