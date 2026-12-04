"use client";

import { useEffect, useState } from "react";

type Theme = "light" | "dark";

export function ThemeToggle({ defaultTheme }: { defaultTheme?: Theme } = {}) {
  const [theme, setTheme] = useState<Theme>(defaultTheme ?? "dark");

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("querio-theme");
    const preferredTheme = window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
    const initialTheme = savedTheme === "light" || savedTheme === "dark"
      ? savedTheme
      : defaultTheme ?? preferredTheme;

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
