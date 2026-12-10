"use client";

import { useLayoutEffect, useState } from "react";

type Theme = "light" | "dark";

export function ThemeToggle({ defaultTheme }: { defaultTheme?: Theme } = {}) {
  const [theme, setTheme] = useState<Theme>(defaultTheme ?? "dark");

  useLayoutEffect(() => {
    let savedTheme: string | null = null;
    try {
      savedTheme = window.localStorage.getItem("querio-theme");
    } catch {
      // Keep the theme already applied to the document when browser storage is unavailable.
    }
    const preferredTheme = window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
    const documentTheme = document.documentElement.dataset.theme;
    const initialTheme = savedTheme === "light" || savedTheme === "dark"
      ? savedTheme
      : defaultTheme ?? (documentTheme === "light" || documentTheme === "dark" ? documentTheme : preferredTheme);

    setTheme(initialTheme);
    document.documentElement.dataset.theme = initialTheme;
  }, [defaultTheme]);

  function changeTheme(nextTheme: Theme) {
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    window.localStorage.setItem("querio-theme", nextTheme);
  }

  return (
    <div className="theme-toggle" role="group" aria-label="Color theme">
      <button
        aria-label="Use light theme"
        aria-pressed={theme === "light"}
        className="theme-option"
        onClick={() => changeTheme("light")}
        type="button"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="3.5"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>
        <span>Light</span>
      </button>
      <button
        aria-label="Use dark theme"
        aria-pressed={theme === "dark"}
        className="theme-option"
        onClick={() => changeTheme("dark")}
        type="button"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M20.2 15.1A8.6 8.6 0 0 1 8.9 3.8 8.7 8.7 0 1 0 20.2 15.1Z"/></svg>
        <span>Dark</span>
      </button>
    </div>
  );
}
