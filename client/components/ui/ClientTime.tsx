"use client";

import { useEffect, useState } from "react";
import { compactTime, timeAgo } from "@/lib/format";

/**
 * Relative times depend on the current clock.
 * Rendering them only after mount keeps the prerendered HTML stable and matches after hydration.
 */
export function ClientTime({ iso, compact = false }: { iso: string | null; compact?: boolean }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const text = mounted ? (compact ? compactTime(iso) : timeAgo(iso)) : compact ? "—" : "—";
  return <span suppressHydrationWarning>{text}</span>;
}
