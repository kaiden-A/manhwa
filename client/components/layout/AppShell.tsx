"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { api, ApiError, type User } from "@/lib/api";

const NAV = [
  { href: "/", label: "Today", jp: "今日", index: "01", icon: TodayIcon },
  { href: "/library", label: "Library", jp: "本棚", index: "02", icon: LibraryIcon },
  { href: "/discover", label: "Discover", jp: "検索", index: "03", icon: CompassIcon },
  { href: "/settings", label: "Settings", jp: "設定", index: "04", icon: GearIcon },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [me, setMe] = useState<User | null>(null);

  useEffect(() => {
    api
      .me()
      .then(setMe)
      .catch(async (err) => {
        if (err instanceof ApiError && err.status === 401) {
          try {
            await api.logout();
          } finally {
            window.location.href = "/login";
          }
        }
      });
  }, []);

  const signOut = async () => {
    try {
      await api.logout();
    } finally {
      window.location.href = "/login";
    }
  };

  return (
    <div className="flex min-h-dvh w-full flex-col md:flex-row">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:border-2 focus:border-ink focus:bg-vermilion focus:px-3 focus:py-2 focus:text-ink"
      >
        Skip to content
      </a>

      <aside className="hidden w-[248px] shrink-0 border-l-[8px] border-vermilion border-r border-line bg-ink-2/70 px-5 py-6 md:block">
        <Brand />
        <nav className="mt-10 space-y-2" aria-label="Main">
          {NAV.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`group flex items-center gap-3 border-2 px-3 py-2.5 transition-all ${
                  active
                    ? "border-ink bg-paper text-ink shadow-[4px_4px_0_var(--ink)]"
                    : "border-transparent text-muted hover:border-line-strong hover:text-paper"
                }`}
              >
                <span className={`font-mono text-[9px] ${active ? "text-vermilion-deep" : "text-muted"}`}>
                  {item.index}
                </span>
                <item.icon active={active} />
                <span className="flex-1 text-[13px] font-bold tracking-wide">{item.label}</span>
                <span className={`jp text-[10px] ${active ? "text-ink/60" : "text-muted"}`}>{item.jp}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-12 border-t border-line pt-5">
          <p className="kicker">Personal edition</p>
          <p className="mt-2 text-[12px] leading-relaxed text-muted">
            Read in bursts. The shelf remembers where you stopped.
          </p>
        </div>

        <div className="mt-8 border-2 border-ink bg-paper p-3 text-ink shadow-[4px_4px_0_var(--ink)]">
          <div className="flex items-center justify-between">
            <span className="jp text-[11px] font-bold">漫画本棚</span>
            <span className="font-mono text-[9px]">VOL.01</span>
          </div>
          <p className="mt-2 truncate font-mono text-[9px] tracking-[0.08em] text-ink/60">
            {me?.email ?? "reader@local"}
          </p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-3 w-full border-t-2 border-ink/20 pt-2 text-left font-mono text-[9px] uppercase tracking-[0.16em] text-vermilion-deep hover:text-ink"
          >
            退出 / sign out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b-2 border-ink bg-ink/95 px-4 py-3 backdrop-blur md:hidden">
          <Brand compact />
          <div className="flex items-center gap-2">
            <Link href="/discover" className="sticker !rotate-0">
              + 追加
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="Sign out"
              className="flex h-[30px] w-[30px] items-center justify-center border-2 border-line-strong text-muted hover:border-vermilion hover:text-vermilion"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M15 4h4v16h-4M10 8l4 4-4 4M14 12H4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </header>

        <main id="main" className="flex-1 px-4 pb-28 pt-6 md:px-8 md:pb-14 md:pt-8">
          {children}
        </main>

        <nav
          className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-paper/20 bg-ink-2 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
          aria-label="Main"
        >
          <div className="mx-auto flex max-w-md items-stretch justify-around">
            {NAV.map((item) => {
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex min-w-[72px] flex-col items-center gap-0.5 py-2.5 ${
                    active ? "text-vermilion" : "text-muted"
                  }`}
                >
                  {active ? <span className="absolute inset-x-3 top-0 h-[3px] bg-vermilion" aria-hidden /> : null}
                  <item.icon active={active} />
                  <span className="text-[10px] font-bold tracking-wide">{item.label}</span>
                  <span className="jp text-[9px] opacity-70">{item.jp}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="Manhwa Shelf home">
      <span className="grid h-10 w-10 place-items-center border-2 border-ink bg-vermilion text-ink shadow-[3px_3px_0_var(--ink)]">
        <span className="jp text-lg font-bold leading-none">漫</span>
      </span>
      <span className={compact ? "block" : "block"}>
        <span className="display block text-[17px] leading-none tracking-wide">Manhwa Shelf</span>
        <span className="jp mt-1 block text-[9px] tracking-[0.3em] text-muted">漫画本棚</span>
      </span>
    </Link>
  );
}

function TodayIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} aria-hidden>
      <path d="M4 11.5 12 4l8 7.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6.5 10v9h11v-9" strokeLinecap="round" />
    </svg>
  );
}

function LibraryIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} aria-hidden>
      <path d="M5 4.5h4v15H5zM11.5 4.5h3.5v15h-3.5z" strokeLinejoin="round" />
      <path d="m17 6 2.4 13" strokeLinecap="round" />
    </svg>
  );
}

function CompassIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} aria-hidden>
      <circle cx="12" cy="12" r="8" />
      <path d="m15 9-2 4-4 2 2-4 4-2Z" strokeLinejoin="round" />
    </svg>
  );
}

function GearIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} aria-hidden>
      <circle cx="12" cy="12" r="3.2" />
      <path
        d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18"
        strokeLinecap="round"
      />
    </svg>
  );
}
