"use client";

import Link from "next/link";
import { Cover } from "@/components/ui/Cover";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ClientTime } from "@/components/ui/ClientTime";
import type { LibraryEntry } from "@/lib/types";

/**
 * A manga card: artwork fills the panel, a printed caption strip carries the facts.
 * The chapter is a cut-out sticker. Status is a rubber stamp. This card never edits anything.
 */
export function ManhwaCard({ entry, compact = false }: { entry: LibraryEntry; compact?: boolean }) {
  const total = entry.manhwa.total_chapters ?? 0;
  const percent = total > 0 ? Math.min(100, Math.round(((entry.last_chapter - 1) / total) * 100)) : 0;

  return (
    <Link
      href={`/title/${entry.id}`}
      className="group block focus-visible:outline-none"
      aria-label={`${entry.manhwa.title}, chapter ${entry.last_chapter}`}
    >
      <div className="panel panel-hover overflow-hidden">
        <div className="relative">
          <Cover src={entry.manhwa.cover_url} title={entry.manhwa.title} sizes="(max-width: 768px) 45vw, 220px" />
          {entry.manhwa.average_score ? (
            <span className="absolute right-1.5 top-1.5 border-2 border-ink bg-paper px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-ink shadow-[2px_2px_0_var(--ink)]">
              ★ {(entry.manhwa.average_score / 10).toFixed(1)}
            </span>
          ) : null}
          <span className="sticker absolute -bottom-2 left-1.5 !text-[9px]">
            第{entry.last_chapter || 0}話
          </span>
        </div>
        <div className="space-y-1.5 border-t-2 border-ink px-2.5 pb-2.5 pt-3">
          <p className="line-clamp-2 text-[12.5px] font-extrabold leading-tight text-ink">{entry.manhwa.title}</p>
          {!compact && total > 0 ? (
            <div className="progress-ink" aria-hidden>
              <span style={{ width: `${percent}%` }} />
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-2">
            <StatusBadge status={entry.status} />
            <span className="whitespace-nowrap font-mono text-[9px] uppercase text-ink/50" suppressHydrationWarning>
              <ClientTime iso={entry.last_read_at} compact />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
