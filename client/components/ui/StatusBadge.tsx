import { STATUS_META } from "@/lib/format";
import type { ReadingStatus } from "@/lib/types";

export function StatusBadge({ status }: { status: ReadingStatus }) {
  const meta = STATUS_META[status];
  return (
    <span className="stamp" style={{ color: meta.color }}>
      <span className="jp text-[10px] leading-none">{meta.jp}</span>
      <span>{meta.label}</span>
    </span>
  );
}
