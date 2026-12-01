"use client";

import { useState } from "react";
import { COVER_PROPS } from "@/lib/format";

/**
 * The cover is the one piece of remote media on screen.
 * It reserves its box before loading (no layout shift) and falls back to a printed title plate.
 */
export function Cover({
  src,
  title,
  className = "",
  sizes,
  plate = false,
}: {
  src: string | null;
  title: string;
  className?: string;
  sizes?: string;
  plate?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const fallback =
    "repeating-linear-gradient(135deg, rgba(20,16,23,0.14) 0 1px, transparent 1px 8px), linear-gradient(160deg, #f2ead8, #e5d9c1)";

  return (
    <div className={`relative overflow-hidden border-2 border-ink bg-paper ${className}`} style={{ aspectRatio: "2 / 3" }}>
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          {...COVER_PROPS}
          src={src}
          alt={`Cover of ${title}`}
          sizes={sizes}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col justify-between p-2.5" style={{ background: fallback }}>
          <span className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink/50">No cover</span>
          <span className="display text-[13px] leading-[0.95] text-ink">{title}</span>
        </div>
      )}
      {plate ? <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-ink/70 to-transparent" /> : null}
    </div>
  );
}
