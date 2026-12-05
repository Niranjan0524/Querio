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
        <span aria-hidden="true">☼</span>
        <span>Light</span>
      </button>
      <button
        aria-label="Use dark theme"
        aria-pressed={theme === "dark"}
        className="theme-option"
        onClick={() => changeTheme("dark")}
        type="button"
      >
        <span aria-hidden="true">◐</span>
        <span>Dark</span>
      </button>
    </div>
  );
}
