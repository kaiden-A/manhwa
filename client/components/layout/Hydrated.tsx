"use client";

import { useEffect } from "react";

/** Marks the document once React has hydrated, so automation and CSS can wait for the interactive app. */
export function Hydrated() {
  useEffect(() => {
    const check = () => Boolean((window as Window & { SakugaFX?: unknown }).SakugaFX);
    document.documentElement.dataset.hydrated = "true";
    document.documentElement.dataset.sakuga = check() ? "ready" : "loading";
    const timer = window.setInterval(() => {
      if (check()) {
        document.documentElement.dataset.sakuga = "ready";
        window.clearInterval(timer);
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, []);
  return null;
}
