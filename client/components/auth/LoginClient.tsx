"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Hydrated } from "@/components/layout/Hydrated";

export default function LoginClient({ next }: { next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.login(email.trim(), password);
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <Hydrated />
      <div
        className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full opacity-95 sm:h-96 sm:w-96"
        style={{
          background:
            "radial-gradient(rgba(11,10,18,0.5) 1.3px, transparent 1.5px) 0 0 / 6px 6px, var(--vermilion)",
        }}
        aria-hidden
      />
      <div className="relative mx-auto flex min-h-dvh max-w-5xl items-center px-4 py-10">
        <div className="grid w-full items-center gap-10 md:grid-cols-[1fr_0.9fr]">
          <section>
            <p className="kicker">Manhwa Shelf · Vol. 01</p>
            <h1 className="display mt-3 text-[clamp(3rem,8vw,5.4rem)] text-paper">
              Welcome<br />
              <span className="text-sakura">back.</span>
            </h1>
            <p className="jp mt-3 text-[13px] tracking-[0.3em] text-muted">おかえりなさい</p>
            <p className="mt-5 max-w-sm text-[13px] leading-relaxed text-muted">
              One owner, one shelf. Sign in to pick up exactly where you stopped — no reminders, no noise.
            </p>
            <div className="mt-6 inline-flex items-center gap-2 border-l-4 border-vermilion pl-3">
              <span className="jp text-[10px] text-sakura">単独</span>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">private shelf</span>
            </div>
          </section>

          <form onSubmit={submit} className="panel cut-corner relative p-6 sm:p-7" aria-label="Sign in">
            <span className="sticker absolute -top-3 left-5">ログイン</span>
            <p className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-vermilion-deep">Sign in</p>
            <h2 className="display mt-1 text-3xl text-ink">Enter the shelf</h2>

            <div className="mt-6 space-y-4">
              <label className="block">
                <span className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink/60">
                  Email
                </span>
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="mt-1.5 h-11 w-full border-2 border-ink bg-paper-2 px-3 text-[13px] text-ink outline-none placeholder:text-ink/40 focus:border-vermilion focus:ring-0"
                />
              </label>

              <label className="block">
                <span className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink/60">
                  Password
                </span>
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••"
                  className="mt-1.5 h-11 w-full border-2 border-ink bg-paper-2 px-3 text-[13px] text-ink outline-none placeholder:text-ink/40 focus:border-vermilion focus:ring-0"
                />
              </label>
            </div>

            {error ? (
              <p role="alert" className="mt-4 border-2 border-vermilion-deep px-3 py-2 text-[12px] font-semibold text-vermilion-deep">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className="btn btn-accent mt-6 w-full disabled:opacity-60"
            >
              {busy ? "Opening…" : "Enter the shelf →"}
            </button>

            <p className="mt-4 border-t-2 border-ink/20 pt-3 text-[10.5px] leading-relaxed text-ink/60">
              Locked after five wrong attempts. Ask the owner to run{" "}
              <code className="font-mono text-[10px]">python -m app.cli unlock</code> if that happens.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
