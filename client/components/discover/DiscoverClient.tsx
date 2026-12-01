"use client";

import Link from "next/link";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { DiscoverItem, SearchResult } from "@/lib/types";
import { PUBLICATION_LABEL } from "@/lib/format";
import { AppShell } from "@/components/layout/AppShell";
import { Hydrated } from "@/components/layout/Hydrated";
import { Cover } from "@/components/ui/Cover";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { SakugaSearch, SakugaTrack } from "@/components/sakuga/controls";

const SUGGESTIONS = ["Solo Leveling", "Omniscient Reader", "Eleceed", "Lookism", "Murim Login"];

export default function DiscoverClient() {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tracked, setTracked] = useState<Record<string, { tracked: boolean; busy: boolean }>>({});

  const search = async (value: string) => {
    setLoading(true);
    setError(null);
    setQuery(value);
    try {
      const response = await api.search(value);
      setResult(response);
      const next: Record<string, { tracked: boolean; busy: boolean }> = {};
      for (const item of response.items) next[item.external_id] = { tracked: false, busy: false };
      setTracked(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed.");
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const add = async (item: DiscoverItem) => {
    setTracked((current) => ({ ...current, [item.external_id]: { tracked: false, busy: true } }));
    try {
      const added = await api.add(item);
      setTracked((current) => ({ ...current, [item.external_id]: { tracked: added.created, busy: false } }));
    } catch (err) {
      setTracked((current) => ({ ...current, [item.external_id]: { tracked: false, busy: false } }));
      setError(err instanceof ApiError ? err.message : "Could not add that title.");
    }
  };

  return (
    <AppShell>
      <Hydrated />

      <section className="relative overflow-hidden border-b-2 border-line pb-7">
        <div
          className="pointer-events-none absolute -right-16 top-2 hidden h-48 w-48 rounded-full opacity-90 sm:h-60 sm:w-60 lg:block"
          style={{
            background:
              "radial-gradient(rgba(11,10,18,0.5) 1.3px, transparent 1.5px) 0 0 / 6px 6px, var(--sakura)",
          }}
          aria-hidden
        />
        <div className="pointer-events-none absolute right-[15rem] top-8 hidden lg:block" aria-hidden>
          <span className="jp vertical text-[11px] tracking-[0.4em] text-paper/50">新着</span>
        </div>

        <p className="kicker">Discover · 新着</p>
        <h1 className="display mt-2 max-w-2xl text-[clamp(2.7rem,7.6vw,5rem)] text-paper">
          Find your next<br />
          <span className="text-vermilion">long night.</span>
        </h1>
        <p className="mt-4 max-w-lg text-[13px] leading-relaxed text-muted">
          Search Korean manhwa through AniList. Add a title once and it joins the shelf with its cover,
          genres, and chapter count.
        </p>
      </section>

      <div className="mt-6 max-w-2xl">
        <SakugaSearch placeholder="Search by title, e.g. Solo Leveling" busy={loading} onSearch={(value) => void search(value)} />
      </div>

      {!result && !loading ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-muted">Try</span>
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => void search(suggestion)}
              className="border border-line px-2.5 py-1.5 text-[11px] text-muted transition-colors hover:border-line-strong hover:text-paper"
            >
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}

      {error ? (
        <div role="alert" className="mt-6 border-2 border-vermilion bg-vermilion/10 px-4 py-3 text-sm text-paper">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="mt-7 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[150px]" />
          ))}
        </div>
      ) : null}

      {!loading && result ? (
        <section className="mt-7" aria-live="polite">
          <div className="section-rule">
            <span className="font-mono text-[10px] text-vermilion">検索</span>
            <div className="flex items-baseline gap-2">
              <h2 className="display text-2xl text-paper">
                {result.items.length ? `“${query}”` : "No matches"}
              </h2>
              <span className="jp text-[10px] text-muted">検索結果</span>
            </div>
            <Link href="/library" className="ml-auto text-[11px] font-bold text-muted hover:text-paper">
              Open library →
            </Link>
          </div>

          {result.items.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                word="ン"
                title="Nothing found"
                body="AniList only indexes what it has. Try the English or romaji name, or a shorter word."
              />
            </div>
          ) : (
            <ul className="mt-4 space-y-4">
              {result.items.map((item, index) => {
                const state = tracked[item.external_id] ?? { tracked: false, busy: false };
                return (
                  <li key={item.external_id} className="panel p-3 sm:p-4">
                    <div className="flex gap-3 sm:gap-4">
                      <div className="flex w-7 shrink-0 justify-center pt-1">
                        <span className="display text-[26px] leading-none text-vermilion-deep">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                      </div>
                      <Cover
                        src={item.cover_url}
                        title={item.title}
                        className="w-[82px] shrink-0 shadow-[3px_3px_0_var(--ink)]"
                        sizes="82px"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="display line-clamp-2 text-[19px] leading-[0.95] text-ink">{item.title}</h3>
                            {item.title_romaji && item.title_romaji !== item.title ? (
                              <p className="mt-1 truncate text-[11px] on-paper-muted">{item.title_romaji}</p>
                            ) : null}
                          </div>
                          {item.average_score ? (
                            <span className="stamp !rotate-2 !text-[9px] text-ink">
                              ★ {(item.average_score / 10).toFixed(1)}
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className="stamp !rotate-0 !text-[8.5px] text-ink">
                            {PUBLICATION_LABEL[item.publication_status]}
                          </span>
                          <span className="stamp !rotate-0 !text-[8.5px] text-ink">
                            {item.total_chapters ? `${item.total_chapters} ch` : "Chapters ?"}
                          </span>
                          {item.genres.slice(0, 2).map((genre) => (
                            <span key={genre} className="stamp !rotate-0 !text-[8.5px] text-ink/70">
                              {genre}
                            </span>
                          ))}
                        </div>

                        <p className="mt-2 line-clamp-2 text-[11.5px] leading-relaxed on-paper-muted">
                          {item.description ?? "No description on AniList yet."}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          <SakugaTrack
                            tracked={state.tracked}
                            busy={state.busy}
                            label="Track"
                            onChange={() => {
                              if (!state.tracked) void add(item);
                            }}
                          />
                          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/40">
                            AniList #{item.external_id}
                          </span>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <p className="mt-5 text-[11.5px] leading-relaxed text-muted">
            Added titles start as <span className="text-paper">積読 / plan to read</span>. Open a title and step the
            chapter to move it to 読書中 / reading.
          </p>
        </section>
      ) : null}
    </AppShell>
  );
}
