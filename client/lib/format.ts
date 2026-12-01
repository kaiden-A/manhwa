import type { PublicationStatus, ReadingStatus } from "@/lib/types";

export const STATUS_META: Record<ReadingStatus, { label: string; jp: string; color: string }> = {
  reading: { label: "Reading", jp: "読書中", color: "#c8341a" },
  rereading: { label: "Re-reading", jp: "再読", color: "#b3245e" },
  completed: { label: "Completed", jp: "読了", color: "#2f6f45" },
  on_hold: { label: "On hold", jp: "保留", color: "#8a5a0f" },
  dropped: { label: "Dropped", jp: "中断", color: "#6f645b" },
  plan_to_read: { label: "Plan to read", jp: "積読", color: "#5d534b" },
};

export const PUBLICATION_LABEL: Record<PublicationStatus, string> = {
  ongoing: "Ongoing",
  completed: "Finished",
  hiatus: "Hiatus",
  cancelled: "Cancelled",
  not_yet_published: "Upcoming",
  unknown: "Unknown",
};

export function chapterLabel(value: number): string {
  return `Chapter ${value}`;
}

export function score(value: number | null): string {
  return value ? `${(value / 10).toFixed(1)}` : "—";
}

export function timeAgo(iso: string | null): string {
  if (!iso) return "Not started";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "Not started";
  const seconds = Math.max(1, Math.round((Date.now() - then) / 1000));
  if (seconds < 60) return "Just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months} mo ago`;
  return `${Math.round(months / 12)} yr ago`;
}

/** Short form for narrow cards: "now", "5m", "2h", "3d", "2mo". */
export function compactTime(iso: string | null): string {
  if (!iso) return "—";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "—";
  const minutes = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months}mo`;
  return `${Math.round(months / 12)}y`;
}

export function weekday(date: string): string {
  const labels = ["日", "月", "火", "水", "木", "金", "土"];
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return labels[day] ?? "";
}

/** Kept out of render paths: callers decide when the clock is safe to read (after mount). */
export function greetingForHour(hour: number): string {
  if (hour < 5) return "Late night reading";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** Covers are remote CDN images; the browser should not send a referrer to AniList. */
export const COVER_PROPS = { referrerPolicy: "no-referrer" as const, loading: "lazy" as const };
