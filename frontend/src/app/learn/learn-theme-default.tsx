"use client";

import { useLayoutEffect } from "react";

export function LearnThemeDefault() {
  useLayoutEffect(() => {
    const savedTheme = window.localStorage.getItem("querio-theme");
    const theme = savedTheme === "dark" || savedTheme === "light" ? savedTheme : "light";
    document.documentElement.dataset.theme = theme;
  }, []);

  return null;
}
