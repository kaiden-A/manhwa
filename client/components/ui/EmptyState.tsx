import Link from "next/link";
import type { ReactNode } from "react";

export function EmptyState({
  word,
  title,
  body,
  action,
}: {
  word: string;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="panel cut-corner flex flex-col items-center gap-5 px-6 py-12 text-center">
      <span className="empty-kanji" aria-hidden>
        {word}
      </span>
      <div className="space-y-2">
        <h3 className="display text-2xl text-ink">{title}</h3>
        <p className="mx-auto max-w-sm text-[13px] leading-relaxed on-paper-muted">{body}</p>
      </div>
      {action}
    </div>
  );
}

export function DiscoverLink() {
  return (
    <Link href="/discover" className="sticker !rotate-0 px-4 py-2.5 text-[12px]">
      検索 · find a title
    </Link>
  );
}
