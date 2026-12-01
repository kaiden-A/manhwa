"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import type { LibraryEntry, LibraryList, ReadingStatus, SortKey } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { Hydrated } from "@/components/layout/Hydrated";
import { ManhwaCard } from "@/components/ui/ManhwaCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { SakugaSearch } from "@/components/sakuga/controls";

const FILTERS: Array<{ key: ReadingStatus | "all"; label: string; jp: string }> = [
  { key: "all", label: "All", jp: "全部" },
  { key: "reading", label: "Reading", jp: "読書中" },
  { key: "rereading", label: "Re-reading", jp: "再読" },
  { key: "on_hold", label: "On hold", jp: "保留" },
  { key: "completed", label: "Completed", jp: "読了" },
  { key: "dropped", label: "Dropped", jp: "中断" },
  { key: "plan_to_read", label: "Plan", jp: "積読" },
];

const SORTS: Array<{ key: SortKey; label: string }> = [
  { key: "last_read", label: "Last read" },
  { key: "recently_added", label: "Recently added" },
  { key: "title", label: "Title" },
  { key: "progress", label: "Progress" },
];

export default function LibraryClient({ initialStatus }: { initialStatus?: string }) {
  const [status, setStatus] = useState<ReadingStatus | "all">(
    (FILTERS.some((f) => f.key === initialStatus) ? initialStatus : "all") as ReadingStatus | "all",
  );
  const [sort, setSort] = useState<SortKey>("last_read");
  const [q, setQ] = useState("");
  const [data, setData] = useState<LibraryList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .library({ q: q || undefined, status, sort })
      .then((result) => {
        if (!cancelled) {
          setData(result);
          setError(null);
        }
      })
      .catch((err: Error) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [q, status, sort]);

  const counts = data?.counts;
  const total = useMemo(() => (counts ? Object.values(counts).reduce((a, b) => a + b, 0) : 0), [counts]);
  const current = FILTERS.find((f) => f.key === status);

  return (
    <AppShell>
      <Hydrated />

      <section className="relative border-b-2 border-line pb-6">
        <div className="flex items-start justify-between">
          <div>
            <p className="kicker">My shelf · 本棚</p>
            <h1 className="display mt-2 text-[clamp(2.8rem,8vw,5.4rem)] text-paper">Library</h1>
          </div>
          <div className="mt-1 flex flex-col items-end gap-2">
            <span className="sticker !rotate-2">{total} titles</span>
            <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-muted">個人コレクション</span>
          </div>
        </div>
        <p className="mt-3 max-w-lg text-[13px] leading-relaxed text-muted">
          Every title you track, stamped with where you stopped and when you last opened it.
        </p>
      </section>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="sm:max-w-sm">
          <SakugaSearch placeholder="Filter your shelf by title" onSearch={setQ} />
        </div>
        <div className="flex items-center gap-2 sm:ml-auto">
          <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">Sort</span>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as SortKey)}
            className="field !min-h-[42px] !w-auto !border-line-strong !bg-ink-2 pr-8 text-[12px]"
            aria-label="Sort library"
          >
            {SORTS.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div
        className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
        role="tablist"
        aria-label="Filter by status"
      >
        {FILTERS.map((filter) => {
          const active = status === filter.key;
          const count = filter.key === "all" ? total : counts?.[filter.key] ?? 0;
          return (
            <button
              key={filter.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStatus(filter.key)}
              className={`inline-flex shrink-0 items-center gap-2 border-2 px-2.5 py-2 text-[11px] font-bold transition-all ${
                active
                  ? "border-ink bg-vermilion text-ink shadow-[3px_3px_0_var(--ink)]"
                  : "border-line bg-transparent text-muted hover:border-line-strong hover:text-paper"
              }`}
            >
              <span className="jp text-[9px] opacity-70">{filter.jp}</span>
              {filter.label}
              <span className={`font-mono text-[9px] ${active ? "text-ink/60" : "text-muted/70"}`}>{count}</span>
            </button>
          );
        })}
      </div>

      {error ? (
        <div role="alert" className="mt-6 border-2 border-vermilion bg-vermilion/10 px-4 py-3 text-sm text-paper">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[2/3.6]" />
          ))}
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            word={q || status !== "all" ? "無" : "ドン"}
            title={q || status !== "all" ? "Nothing matches that filter" : "Nothing on the shelf yet"}
            body={
              q || status !== "all"
                ? "Try a shorter search or a different stamp."
                : "Search a title and put it on the shelf. Its cover, genres, and chapter count come from AniList."
            }
            action={
              <Link href="/discover" className="sticker !rotate-0 px-4 py-2.5 text-[12px]">
                検索 · discover titles
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <div className="mt-6 flex items-baseline justify-between">
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-muted">
              {current?.jp} · {current?.label} — {data.items.length} shown
            </p>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {data.items.map((entry: LibraryEntry) => (
              <ManhwaCard key={entry.id} entry={entry} />
            ))}
          </div>
        </>
      )}

      <p className="mt-10 border-t border-line pt-4 font-mono text-[9.5px] uppercase leading-relaxed tracking-[0.12em] text-muted">
        Stamps: 読書中 reading · 再読 re-reading · 保留 on hold · 読了 completed · 中断 dropped · 積読 plan to read
      </p>
    </AppShell>
  );
}
