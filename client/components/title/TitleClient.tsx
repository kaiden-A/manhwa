"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { LibraryEntry, ReadingEvent, ReadingStatus } from "@/lib/types";
import { PUBLICATION_LABEL } from "@/lib/format";
import { AppShell } from "@/components/layout/AppShell";
import { Hydrated } from "@/components/layout/Hydrated";
import { Cover } from "@/components/ui/Cover";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ClientTime } from "@/components/ui/ClientTime";
import { Skeleton } from "@/components/ui/Skeleton";
import { SakugaStatus, SakugaStepper } from "@/components/sakuga/controls";

export default function TitleClient({ entryId }: { entryId: number }) {
  const [entry, setEntry] = useState<LibraryEntry | null>(null);
  const [events, setEvents] = useState<ReadingEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"status" | "progress" | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([api.entry(entryId), api.history(100)])
      .then(([loaded, history]) => {
        if (cancelled) return;
        setEntry(loaded);
        setEvents(history.filter((event) => event.manhwa.id === loaded.manhwa.id));
        setError(null);
      })
      .catch((err: Error) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [entryId]);

  const setStatus = async (status: ReadingStatus) => {
    if (!entry) return;
    setBusy("status");
    const previous = entry;
    setEntry({ ...entry, status });
    try {
      const updated = await api.patchEntry(entry.id, { status });
      setEntry(updated);
    } catch (err) {
      setEntry(previous);
      setError(err instanceof Error ? err.message : "Could not change the status.");
    } finally {
      setBusy(null);
    }
  };

  const setChapter = async (value: number) => {
    if (!entry) return;
    setBusy("progress");
    const previous = entry;
    setEntry({ ...entry, last_chapter: value });
    try {
      const updated = await api.setProgress(entry.id, value);
      setEntry(updated);
      const history = await api.history(100);
      setEvents(history.filter((event) => event.manhwa.id === updated.manhwa.id));
    } catch (err) {
      setEntry(previous);
      setError(err instanceof Error ? err.message : "Could not save that chapter.");
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <Hydrated />
        <Skeleton className="h-72" />
        <div className="mt-4 grid gap-4 md:grid-cols-[1.25fr_1fr]">
          <Skeleton className="h-56" />
          <Skeleton className="h-56" />
        </div>
      </AppShell>
    );
  }

  if (error && !entry) {
    return (
      <AppShell>
        <Hydrated />
        <div className="panel p-6">
          <p className="kicker !text-vermilion-deep">Not found</p>
          <h1 className="display mt-2 text-3xl text-ink">That title is not on your shelf</h1>
          <p className="mt-2 text-sm on-paper-muted">{error}</p>
          <Link href="/library" className="sticker !rotate-0 mt-5 px-4 py-2.5">
            Back to library
          </Link>
        </div>
      </AppShell>
    );
  }

  if (!entry) return null;

  const manhwa = entry.manhwa;
  const total = manhwa.total_chapters;
  const remaining = total ? Math.max(0, total - Math.max(0, entry.last_chapter - 1)) : null;
  const percent = total && total > 0 ? Math.min(100, Math.round(((entry.last_chapter - 1) / total) * 100)) : 0;

  return (
    <AppShell>
      <Hydrated />

      <Link
        href="/library"
        className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted hover:text-paper"
      >
        ← 本棚 / library
      </Link>

      {/* Cover-first title plate */}
      <section className="panel-dark relative mt-3 overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage: manhwa.cover_url
              ? `linear-gradient(90deg, rgba(11,10,18,0.2), rgba(11,10,18,0.97)), url("${manhwa.cover_url}")`
              : undefined,
            backgroundSize: "cover",
            backgroundPosition: "right center",
            filter: "blur(26px) saturate(1.1)",
            transform: "scale(1.18)",
          }}
          aria-hidden
        />
        <div className="relative flex flex-col gap-5 p-5 sm:flex-row sm:p-6">
          <Cover
            src={manhwa.cover_url}
            title={manhwa.title}
            className="w-[132px] shrink-0 shadow-[6px_6px_0_var(--ink)]"
            sizes="132px"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={entry.status} />
              <span className="stamp !rotate-1 !text-[8.5px] text-paper/80">
                {PUBLICATION_LABEL[manhwa.publication_status]}
              </span>
              {manhwa.average_score ? (
                <span className="stamp !rotate-2 !text-[8.5px] text-gold">★ {(manhwa.average_score / 10).toFixed(1)}</span>
              ) : null}
              <span className="ml-auto hidden font-mono text-[9px] uppercase tracking-[0.18em] text-sakura sm:block">
                本棚に追加済み
              </span>
            </div>
            <h1 className="display mt-2 text-[clamp(1.9rem,5.4vw,3.4rem)] text-paper">{manhwa.title}</h1>
            {manhwa.title_romaji && manhwa.title_romaji !== manhwa.title ? (
              <p className="mt-1 text-[12px] text-muted">{manhwa.title_romaji}</p>
            ) : null}
            <p className="mt-3 max-w-xl text-[12.5px] leading-relaxed text-paper/75">
              {manhwa.description ?? "No description yet."}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {manhwa.genres.map((genre) => (
                <span key={genre} className="chip !min-h-[26px] !text-[9px]">
                  {genre}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {error ? (
        <div role="alert" className="mt-4 border-2 border-vermilion bg-vermilion/10 px-4 py-3 text-sm text-paper">
          {error}
        </div>
      ) : null}

      <section className="mt-4 grid gap-4 md:grid-cols-[1.25fr_1fr]">
        {/* Resume point: the most important number on the page */}
        <div className="panel cut-corner relative p-5">
          <span className="sticker absolute -top-3 right-4">第{entry.last_chapter}話</span>
          <p className="font-mono text-[9.5px] uppercase tracking-[0.22em] text-vermilion-deep">
            続きから / where you left off
          </p>
          <div className="mt-2 flex items-end justify-between gap-3">
            <div>
              <p className="display text-[clamp(3rem,9vw,4.4rem)] leading-none text-ink">
                {entry.last_chapter > 0 ? entry.last_chapter : "—"}
              </p>
              <p className="mt-1 font-mono text-[9.5px] uppercase tracking-[0.12em] text-ink/60">
                {total ? `of ${total} chapters` : "chapter count unknown"} · <ClientTime iso={entry.last_read_at} />
              </p>
            </div>
            <span className="display text-[22px] text-ink/30">{total ? `${percent}%` : ""}</span>
          </div>
          {total ? (
            <div className="progress-ink mt-4" aria-hidden>
              <span style={{ width: `${percent}%` }} />
            </div>
          ) : null}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <SakugaStepper
              value={entry.last_chapter}
              max={total}
              busy={busy === "progress"}
              onChange={(value) => void setChapter(value)}
            />
            {remaining !== null ? (
              <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-ink/60">
                {remaining} left
              </span>
            ) : null}
          </div>
          <div className="mt-5 flex max-w-full flex-wrap gap-2">
            <SakugaStatus
              value={entry.status}
              busy={busy === "status"}
              onChange={(value) => void setStatus(value as ReadingStatus)}
              className="max-w-full"
            />
          </div>
        </div>

        <div className="panel cut-corner p-5">
          <p className="font-mono text-[9.5px] uppercase tracking-[0.22em] text-vermilion-deep">記録 / reading log</p>
          <h2 className="display mt-1 text-2xl text-ink">Chapters</h2>
          {events.length === 0 ? (
            <p className="mt-4 text-sm on-paper-muted">Step a chapter to start the history.</p>
          ) : (
            <ol className="mt-4 max-h-80 space-y-3 overflow-auto pr-1">
              {events.map((event) => (
                <li key={event.id} className="flex items-start gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-ink bg-vermilion font-mono text-[10px] font-semibold text-ink">
                    {event.chapter}
                  </span>
                  <div>
                    <p className="text-[12.5px] font-bold text-ink">
                      {event.source === "manual" ? "Marked manually" : `Read to ch. ${event.chapter}`}
                    </p>
                    <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-ink/50">
                      <ClientTime iso={event.created_at} />
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-4 border-t-2 border-ink/20 pt-3 text-[11px] leading-relaxed text-ink/60">
            This log is append-only. The number on the left is a summary of it, so a history can be replayed later.
          </p>
        </div>
      </section>
    </AppShell>
  );
}
