"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { greetingForHour, weekday } from "@/lib/format";
import type { LibraryEntry, ReadingEvent, Stats } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { Hydrated } from "@/components/layout/Hydrated";
import { Cover } from "@/components/ui/Cover";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ManhwaCard } from "@/components/ui/ManhwaCard";
import { ClientTime } from "@/components/ui/ClientTime";
import { EmptyState } from "@/components/ui/EmptyState";
import { SakugaStepper } from "@/components/sakuga/controls";
import { Skeleton } from "@/components/ui/Skeleton";

export default function TodayClient() {
  const [greeting, setGreeting] = useState<string | null>(null);
  const [items, setItems] = useState<LibraryEntry[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [events, setEvents] = useState<ReadingEvent[]>([]);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setGreeting(greetingForHour(new Date().getHours()));
  }, []);

  const load = useCallback(async () => {
    try {
      const [library, nextStats, history] = await Promise.all([
        api.library({ sort: "last_read" }),
        api.stats(),
        api.history(6),
      ]);
      setItems(library.items);
      setStats(nextStats);
      setEvents(history);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your shelf.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const saveProgress = async (entry: LibraryEntry, chapter: number) => {
    setBusyId(entry.id);
    try {
      const updated = await api.setProgress(entry.id, chapter);
      setItems((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      void load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save progress.");
    } finally {
      setBusyId(null);
    }
  };

  const reading = items.filter((item) => item.status === "reading" || item.status === "rereading");
  const latest = [...items].sort((a, b) => (b.last_read_at ?? "").localeCompare(a.last_read_at ?? ""))[0];
  const shelf = Array.from(new Map(items.map((item) => [item.manhwa.id, item])).values()).slice(0, 8);
  const continueList = reading.slice(0, 6);
  const maxDay = Math.max(1, ...(stats?.weekly_activity.map((day) => day.chapter_count) ?? [1]));

  return (
    <AppShell>
      <Hydrated />

      <section className="relative overflow-hidden border-b-2 border-line pb-7">
        <div
          className="pointer-events-none absolute -right-14 -top-16 hidden h-52 w-52 rounded-full opacity-95 sm:h-64 sm:w-64 lg:block"
          style={{
            background:
              "radial-gradient(rgba(11,10,18,0.5) 1.3px, transparent 1.5px) 0 0 / 6px 6px, var(--vermilion)",
          }}
          aria-hidden
        />
        <div className="pointer-events-none absolute right-[16rem] top-6 hidden lg:block" aria-hidden>
          <span className="jp vertical text-[11px] tracking-[0.4em] text-paper/40">漫画本棚</span>
        </div>

        <div className="flex items-center justify-between">
          <p className="kicker !text-sakura">Manhwa Shelf · Vol. 01</p>
          <span className="hidden font-mono text-[10px] uppercase tracking-[0.2em] text-muted sm:block">
            続きから — continue
          </span>
        </div>

        <h1
          className="display mt-3 max-w-2xl text-[clamp(2.7rem,8vw,5.6rem)] text-paper"
          suppressHydrationWarning
        >
          {greeting ?? "Welcome back"},<br />
          <span className="text-sakura">reader.</span>
        </h1>

        <p className="mt-4 max-w-md text-[13px] leading-relaxed text-muted">
          You read in bursts. The shelf remembers the exact chapter you stopped at — no reminders,
          no noise.
        </p>

        <div className="mt-5 inline-flex items-center gap-2 border-l-4 border-vermilion pl-3">
          <span className="jp text-[10px] text-sakura">記録</span>
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
            Saved after every change
          </span>
        </div>
      </section>

      {error ? (
        <div role="alert" className="mt-6 border-2 border-vermilion bg-vermilion/10 px-4 py-3 text-sm text-paper">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="mt-7">
          <EmptyState
            word="ドン"
            title="The shelf is empty"
            body="Search AniList for a manhwa and put it on the shelf. Covers, genres, and chapter counts come with it."
            action={
              <Link href="/discover" className="sticker !rotate-0 px-4 py-2.5 text-[12px]">
                検索 · find your first title
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <section className="mt-7 grid gap-4 md:grid-cols-[1.45fr_1fr]" aria-label="Continue reading">
            {latest ? (
              <div className="panel cut-corner p-4 sm:p-5">
                <span className="sticker absolute -top-3 right-4">第{latest.last_chapter}話</span>
                <div className="flex items-start gap-4">
                  <Cover
                    src={latest.manhwa.cover_url}
                    title={latest.manhwa.title}
                    className="w-[96px] shrink-0 shadow-[4px_4px_0_var(--ink)]"
                    sizes="96px"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-vermilion-deep">
                      続きから / pick up where you left off
                    </p>
                    <h2 className="display mt-1 line-clamp-2 text-[clamp(1.35rem,3.4vw,1.9rem)] text-ink">
                      {latest.manhwa.title}
                    </h2>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <StatusBadge status={latest.status} />
                      <span className="font-mono text-[9.5px] uppercase tracking-wide text-ink/50" suppressHydrationWarning>
                        <ClientTime iso={latest.last_read_at} />
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <SakugaStepper
                        value={latest.last_chapter}
                        max={latest.manhwa.total_chapters}
                        busy={busyId === latest.id}
                        onChange={(value) => void saveProgress(latest, value)}
                      />
                      <Link
                        href={`/title/${latest.id}`}
                        className="text-[11px] font-bold uppercase tracking-wide text-ink underline decoration-vermilion decoration-2 underline-offset-4"
                      >
                        Open title
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2.5">
              <StatTile en="Reading" jp="読書中" value={stats?.counts.reading ?? 0} hint="in progress" />
              <StatTile en="Completed" jp="読了" value={stats?.counts.completed ?? 0} hint="finished" />
              <StatTile en="Chapters" jp="話数" value={stats?.chapters_completed ?? 0} hint="completed" />
              <StatTile en="Streak" jp="連続" value={stats?.current_streak_days ?? 0} hint="days in a row" />
            </div>
          </section>

          <section className="mt-10" aria-labelledby="continue-heading">
            <div className="section-rule">
              <span className="font-mono text-[10px] text-vermilion">01</span>
              <div className="flex items-baseline gap-2">
                <h2 id="continue-heading" className="display text-2xl text-paper">
                  Currently reading
                </h2>
                <span className="jp text-[10px] text-muted">読書中</span>
              </div>
              <Link href="/library?status=reading" className="ml-auto text-[11px] font-bold text-muted hover:text-paper">
                All →
              </Link>
            </div>
            {continueList.length === 0 ? (
              <p className="mt-4 text-sm text-muted">Nothing is marked reading yet.</p>
            ) : (
              <div className="-mx-4 mt-4 flex gap-3 overflow-x-auto px-4 pb-3 [scrollbar-width:none] md:mx-0 md:px-0">
                {continueList.map((entry) => (
                  <div key={entry.id} className="w-[168px] shrink-0">
                    <ManhwaCard entry={entry} />
                    <div className="mt-3 flex justify-center">
                      <SakugaStepper
                        value={entry.last_chapter}
                        max={entry.manhwa.total_chapters}
                        busy={busyId === entry.id}
                        onChange={(value) => void saveProgress(entry, value)}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="mt-10 grid gap-4 lg:grid-cols-[1.5fr_1fr]" aria-label="This week and recent history">
            <div className="panel-dark p-5">
              <div className="flex items-end justify-between">
                <div>
                  <p className="kicker">記録 / last 7 days</p>
                  <h2 className="display mt-1 text-xl text-paper">Reading rhythm</h2>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-wide text-muted">
                  {stats?.chapters_this_week ?? 0} chapters
                </span>
              </div>
              <div className="mt-6 flex h-32 items-end gap-2">
                {(stats?.weekly_activity ?? []).map((day) => (
                  <div key={day.date} className="flex flex-1 flex-col items-center gap-2">
                    <div className="flex h-24 w-full items-end justify-center border-b border-line pb-0">
                      <div
                        className="w-full max-w-[28px] border-x border-t border-ink/40 transition-[height] duration-500"
                        style={{
                          height: `${Math.max(4, (day.chapter_count / maxDay) * 100)}%`,
                          background:
                            day.chapter_count > 0
                              ? "repeating-linear-gradient(-45deg, var(--vermilion) 0 5px, var(--vermilion-deep) 5px 10px)"
                              : "rgba(242,234,216,0.08)",
                        }}
                        title={`${day.date}: ${day.chapter_count} chapters`}
                      />
                    </div>
                    <span className="jp text-[10px] text-muted">{weekday(day.date)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="panel cut-corner p-5">
              <p className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-vermilion-deep">記録 / reading log</p>
              <h2 className="display mt-1 text-xl text-ink">Recent</h2>
              {events.length === 0 ? (
                <p className="mt-4 text-sm on-paper-muted">Chapter updates will appear here.</p>
              ) : (
                <ol className="mt-4 space-y-3">
                  {events.map((event) => (
                    <li key={event.id} className="flex items-start gap-3">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-ink bg-vermilion font-mono text-[10px] font-semibold text-ink">
                        {event.chapter}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-bold text-ink">{event.manhwa.title}</p>
                        <p className="font-mono text-[9px] uppercase tracking-wide text-ink/50" suppressHydrationWarning>
                          <ClientTime iso={event.created_at} /> · {event.source}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>

          <section className="mt-10" aria-labelledby="shelf-heading">
            <div className="section-rule">
              <span className="font-mono text-[10px] text-vermilion">02</span>
              <div className="flex items-baseline gap-2">
                <h2 id="shelf-heading" className="display text-2xl text-paper">
                  Recently shelved
                </h2>
                <span className="jp text-[10px] text-muted">本棚</span>
              </div>
              <Link href="/library" className="ml-auto text-[11px] font-bold text-muted hover:text-paper">
                Library →
              </Link>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {shelf.map((entry) => (
                <ManhwaCard key={entry.id} entry={entry} />
              ))}
            </div>
          </section>
        </>
      )}
    </AppShell>
  );
}

function StatTile({ en, jp, value, hint }: { en: string; jp: string; value: number; hint: string }) {
  return (
    <div className="panel stat-tile">
      <div className="flex items-start justify-between">
        <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/60">{en}</span>
        <span className="jp text-[10px] text-vermilion-deep">{jp}</span>
      </div>
      <div>
        <span className="display block text-[clamp(1.9rem,5vw,2.6rem)] leading-none text-ink">{value}</span>
        <span className="mt-1 block font-mono text-[9px] uppercase tracking-[0.1em] text-ink/50">{hint}</span>
      </div>
    </div>
  );
}
