"use client";

import { useEffect } from "react";

/**
 * Sakuga's core and components are plain scripts, not modules.
 * They register custom elements (<sakuga-track>, <sakuga-status>, ...) once.
 * Loading them in the browser keeps them out of the server bundle.
 */
const FILES = [
  "/sakuga/core.js",
  "/sakuga/track-button.js",
  "/sakuga/status-picker.js",
  "/sakuga/chapter-stepper.js",
  "/sakuga/search-field.js",
];

export default function SakugaLoader() {
  useEffect(() => {
    let cancelled = false;
    for (const src of FILES) {
      if (document.querySelector(`script[data-sakuga="${src}"]`)) continue;
      const script = document.createElement("script");
      script.src = src;
      script.async = false;
      script.dataset.sakuga = src;
      document.head.appendChild(script);
    }
    return () => {
      cancelled = true;
      if (cancelled) return;
    };
  }, []);

  return null;
}
