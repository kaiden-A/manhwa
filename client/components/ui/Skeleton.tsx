export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      className={`relative overflow-hidden border border-line bg-ink-3/70 ${className}`}
      aria-hidden
    >
      <div className="absolute inset-0 bg-[repeating-linear-gradient(-45deg,transparent_0_10px,rgba(242,234,216,0.04)_10px_11px)]" />
    </div>
  );
}
