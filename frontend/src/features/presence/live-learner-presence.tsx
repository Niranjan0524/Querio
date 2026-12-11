"use client";

import { createContext, useContext, useEffect, useState } from "react";

type PresenceState = { status: "loading" } | { status: "unavailable" } | { status: "ready"; count: number };
const PresenceContext = createContext<PresenceState>({ status: "loading" });
const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080").replace(/\/$/, "");

export function LiveLearnerPresenceProvider({ children }: { children: React.ReactNode }) {
  const [presence, setPresence] = useState<PresenceState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    let heartbeatInFlight = false;
    let countInFlight = false;
    let heartbeatController: AbortController | null = null;
    let countController: AbortController | null = null;

    const loadSessionID = () => {
      const existing = window.sessionStorage.getItem("querio-presence-session");
      if (existing) return existing;
      const sessionID = window.crypto.randomUUID();
      window.sessionStorage.setItem("querio-presence-session", sessionID);
      return sessionID;
    };

    const refreshCount = async () => {
      if (!active || countInFlight) return;
      countInFlight = true;
      countController = new AbortController();
      const timeout = window.setTimeout(() => countController?.abort(), 8_000);
      try {
        const response = await fetch(`${API_BASE}/api/presence/count`, { signal: countController.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Presence count unavailable");
        const payload = await response.json() as { count?: unknown };
        if (typeof payload.count !== "number" || !Number.isSafeInteger(payload.count) || payload.count < 0) throw new Error("Invalid presence count");
        if (active) setPresence({ status: "ready", count: payload.count });
      } catch {
        if (active && !document.hidden) setPresence({ status: "unavailable" });
      } finally {
        window.clearTimeout(timeout);
        countInFlight = false;
        countController = null;
      }
    };

    const sendHeartbeat = async (sessionID: string) => {
      if (!active || heartbeatInFlight) return false;
      heartbeatInFlight = true;
      heartbeatController = new AbortController();
      const timeout = window.setTimeout(() => heartbeatController?.abort(), 8_000);
      try {
        const response = await fetch(`${API_BASE}/api/presence/heartbeat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session_id: sessionID }),
          signal: heartbeatController.signal,
        });
        if (!response.ok) throw new Error("Presence heartbeat unavailable");
        return true;
      } catch {
        if (active && !document.hidden) setPresence({ status: "unavailable" });
        return false;
      } finally {
        window.clearTimeout(timeout);
        heartbeatInFlight = false;
        heartbeatController = null;
      }
    };

    let sessionID: string;
    try {
      sessionID = loadSessionID();
    } catch {
      setPresence({ status: "unavailable" });
      return () => { active = false; };
    }

    const refreshPresence = async () => {
      if (!active || document.hidden) return;
      if (await sendHeartbeat(sessionID)) await refreshCount();
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        heartbeatController?.abort();
        countController?.abort();
      } else {
        void refreshPresence();
      }
    };

    void refreshPresence();
    const heartbeatTimer = window.setInterval(() => {
      if (!document.hidden) void sendHeartbeat(sessionID);
    }, 40_000);
    const countTimer = window.setInterval(() => {
      if (!document.hidden) void refreshCount();
    }, 60_000);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      active = false;
      window.clearInterval(heartbeatTimer);
      window.clearInterval(countTimer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      heartbeatController?.abort();
      countController?.abort();
    };
  }, []);

  return <PresenceContext.Provider value={presence}>{children}</PresenceContext.Provider>;
}

function PresenceBadge() {
  const presence = useContext(PresenceContext);
  if (presence.status === "unavailable") return null;
  if (presence.status === "loading") return <span className="live-learners-slot" aria-hidden="true" />;

  return (
    <span className="live-learners-badge" aria-label={`${presence.count} learners practicing SQL right now`}>
      <span className="live-learners-dot" aria-hidden="true" />
      <strong>{presence.count.toLocaleString()}</strong>
      <span className="live-learners-label">learners practicing SQL right now</span>
      <span className="live-learners-mobile-label">live</span>
    </span>
  );
}

// Presence is only needed where the badge is rendered (the landing page).
export function LiveLearnerBadge() {
  return <LiveLearnerPresenceProvider><PresenceBadge /></LiveLearnerPresenceProvider>;
}
