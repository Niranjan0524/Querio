"use client";

import { useEffect, useState } from "react";

export function CopySqlButton({ query }: { query: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");

  useEffect(() => {
    if (status === "idle") return;
    const timeout = window.setTimeout(() => setStatus("idle"), 1800);
    return () => window.clearTimeout(timeout);
  }, [status]);

  async function copy() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard access is unavailable.");
      await navigator.clipboard.writeText(query);
      setStatus("copied");
    } catch {
      setStatus("error");
    }
  }

  return (
    <span className="learn-copy-control">
      <button aria-label={status === "copied" ? "SQL copied to clipboard" : "Copy SQL query"} className="learn-copy-button" onClick={copy} title={status === "copied" ? "Copied" : "Copy SQL"} type="button">
        {status === "copied" ? <svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="m4 10 4 4 8-8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg> : <svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><rect x="7" y="6" width="9" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.4" /><path d="M12 6V4.5A1.5 1.5 0 0 0 10.5 3h-6A1.5 1.5 0 0 0 3 4.5v8A1.5 1.5 0 0 0 4.5 14H7" stroke="currentColor" strokeWidth="1.4" /></svg>}
      </button>
      <span aria-live="polite" className={`learn-copy-feedback${status === "error" ? " is-error" : ""}`}>{status === "copied" ? "Copied" : status === "error" ? "Copy unavailable" : ""}</span>
    </span>
  );
}
