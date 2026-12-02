"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type CSSProperties } from "react";
import type { LibraryEntry } from "@/lib/types";
import { STATUS_META } from "@/lib/format";

/** Deep book-cloth colours, picked by id so a title always keeps the same spine. */
const SPINES = ["#7a211a", "#1f3556", "#3c4a27", "#5a2b4c", "#6b3a1e", "#1d4a49", "#4a2a63", "#5c4a1a"];

type BookProps = {
  entry: LibraryEntry;
  pulling: boolean;
  onOpen: (entry: LibraryEntry) => void;
};

function Book({ entry, pulling, onOpen }: BookProps) {
  const width = 94 + ((entry.manhwa.id * 13) % 24);
  const spine = SPINES[entry.manhwa.id % SPINES.length];
  const status = STATUS_META[entry.status];
  const cover = entry.manhwa.cover_url;

  return (
    <li role="listitem" className="shrink-0">
      <button
        type="button"
        onClick={() => onOpen(entry)}
        aria-label={`${entry.manhwa.title}, ${entry.last_chapter ? `chapter ${entry.last_chapter}` : "not started"}, ${status.label}`}
        className={`book ${pulling ? "is-pulling" : ""}`}
        style={{ width, "--spine": spine } as CSSProperties}
      >
        <span
          className={`book-cover ${cover ? "" : "book-cover-fallback"}`}
          style={cover ? { backgroundImage: `url("${cover}")` } : undefined}
          aria-hidden
        />
        <span className="book-label">
          <span className="book-title">{entry.manhwa.title}</span>
          <span className="book-chapter">
            <span>{entry.last_chapter > 0 ? `第${entry.last_chapter}話` : "未読"}</span>
            <span className="book-status-text" style={{ color: status.color }}>
              {status.jp}
            </span>
          </span>
        </span>
        <span className="book-pull" aria-hidden>
          ↧
        </span>
      </button>
    </li>
  );
}

export function Bookshelf({ entries }: { entries: LibraryEntry[] }) {
  const router = useRouter();
  const [pulling, setPulling] = useState<number | null>(null);

  const open = (entry: LibraryEntry) => {
    if (pulling !== null) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      router.push(`/title/${entry.id}`);
      return;
    }
    setPulling(entry.id);
    window.setTimeout(() => router.push(`/title/${entry.id}`), 700);
  };

  return (
    <div className="shelf-scene -mx-4 mt-6 md:-mx-8">
      <span className="shelf-wood shelf-wood-left" aria-hidden />
      <span className="shelf-wood shelf-wood-right" aria-hidden />

      <div className="relative z-[3] flex flex-wrap items-center justify-between gap-2 px-6 py-1 md:px-9">
        <span className="sticker !rotate-0">本棚 / shelf</span>
        <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
          {entries.length} volumes · pull a book
        </span>
      </div>

      <div className="shelf-scroll">
        <ul className="shelf-row" role="list" aria-label="Your shelf">
          {entries.map((entry) => (
            <Book
              key={entry.id}
              entry={entry}
              pulling={pulling === entry.id}
              onOpen={open}
            />
          ))}
          <li role="listitem" className="shrink-0">
            <Link href="/discover" className="ghost-book" aria-label="Add a title to the shelf">
              <span className="text-2xl leading-none" aria-hidden>
                ＋
              </span>
              <span className="font-mono text-[9px] uppercase tracking-[0.16em]">追加</span>
            </Link>
          </li>
        </ul>
      </div>

      <div className="shelf-board" aria-hidden />
    </div>
  );
}

export function BookshelfSkeleton() {
  return (
    <div className="shelf-scene -mx-4 mt-6 md:-mx-8">
      <span className="shelf-wood shelf-wood-left" aria-hidden />
      <span className="shelf-wood shelf-wood-right" aria-hidden />
      <div className="relative z-[3] px-6 py-3 md:px-9">
        <span className="sticker !rotate-0">本棚 / shelf</span>
      </div>
      <div className="shelf-scroll">
        <ul className="shelf-row" aria-hidden>
          {[0, 1, 2, 3].map((index) => (
            <li key={index} className="shrink-0">
              <div className="shelf-skeleton-book border-2 border-ink bg-ink-3/80" style={{ width: 96 + index * 8 }} />
            </li>
          ))}
        </ul>
      </div>
      <div className="shelf-board" aria-hidden />
    </div>
  );
}
