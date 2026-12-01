"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import type { AutomationSettings, Device, InboxItem, IngestLog, PairingCode } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { Hydrated } from "@/components/layout/Hydrated";
import { ClientTime } from "@/components/ui/ClientTime";
import { Skeleton } from "@/components/ui/Skeleton";

const SITE_META: Record<string, { label: string; host: string }> = {
  asura: { label: "Asura Scans", host: "asuracomic.net" },
};

const STATUS_COLOR: Record<string, string> = {
  accepted: "#2f6f45",
  added: "#2f6f45",
  pending: "#8a5a0f",
  duplicate: "#6f645b",
  ignored: "#6f645b",
  test: "#d93a1e",
};

type Patch = Partial<
  Pick<
    AutomationSettings,
    "tracking_enabled" | "auto_add" | "dwell_seconds" | "min_scroll_percent" | "sites"
  >
>;

export default function SettingsClient() {
  const [settings, setSettings] = useState<AutomationSettings | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  const [activity, setActivity] = useState<IngestLog[]>([]);
  const [pairing, setPairing] = useState<PairingCode | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [codeBusy, setCodeBusy] = useState(false);
  const [busyDevice, setBusyDevice] = useState<number | null>(null);
  const [busyInbox, setBusyInbox] = useState<number | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [nextSettings, nextDevices, nextInbox, nextActivity] = await Promise.all([
        api.settings(),
        api.devices(),
        api.inbox(),
        api.activity(8),
      ]);
      setSettings(nextSettings);
      setDevices(nextDevices);
      setInbox(nextInbox);
      setActivity(nextActivity);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load automation settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!pairing) return;
    const tick = () => {
      const ms = new Date(pairing.expires_at).getTime() - Date.now();
      setSecondsLeft(Math.max(0, Math.floor(ms / 1000)));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [pairing]);

  // While a code is open, watch for the browser to appear. There is no push channel; this is the trade.
  useEffect(() => {
    if (!pairing) return;
    const timer = window.setInterval(async () => {
      if (new Date(pairing.expires_at).getTime() <= Date.now()) return;
      try {
        const next = await api.devices();
        if (next.length > devices.length) {
          setDevices(next);
          setPairing(null);
          setNotice("Browser connected. It will pick up these settings on the next chapter.");
        }
      } catch {
        /* the code is still valid; the next tick can try again */
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [pairing, devices.length]);

  const patch = async (body: Patch) => {
    if (!settings) return;
    const previous = settings;
    setSettings({ ...settings, ...body });
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const next = await api.patchSettings(body);
      setSettings(next);
      setSaved(true);
    } catch (err) {
      setSettings(previous);
      setError(err instanceof Error ? err.message : "Could not save that setting.");
    } finally {
      setSaving(false);
    }
  };

  const createCode = async () => {
    setCodeBusy(true);
    setError(null);
    setNotice(null);
    try {
      setPairing(await api.pairingCode());
      setSecondsLeft(10 * 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create a setup code.");
    } finally {
      setCodeBusy(false);
    }
  };

  const copyCode = async () => {
    if (!pairing) return;
    try {
      await navigator.clipboard.writeText(pairing.code);
      setNotice("Code copied.");
    } catch {
      setNotice(`Copy failed. The code is ${pairing.code}.`);
    }
  };

  const revoke = async (device: Device) => {
    if (confirmRevoke !== device.id) {
      setConfirmRevoke(device.id);
      return;
    }
    setBusyDevice(device.id);
    setError(null);
    try {
      await api.revokeDevice(device.id);
      setDevices((current) => current.filter((row) => row.id !== device.id));
      setConfirmRevoke(null);
      setNotice(`${device.name} disconnected.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not disconnect that browser.");
    } finally {
      setBusyDevice(null);
    }
  };

  const resolveInbox = async (item: InboxItem, action: "add" | "dismiss") => {
    setBusyInbox(item.id);
    setError(null);
    try {
      if (action === "add") {
        const entry = await api.addInbox(item.id);
        setNotice(`Added ${entry.manhwa.title} at chapter ${entry.last_chapter}.`);
      } else {
        setNotice(`Dismissed ${item.title}.`);
      }
      setInbox((current) => current.filter((row) => row.id !== item.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resolve that note.");
    } finally {
      setBusyInbox(null);
    }
  };

  const siteEntries = Object.entries({ asura: true, ...(settings?.sites ?? {}) }) as [
    string,
    boolean,
  ][];
  const deviceNames = new Map(devices.map((device) => [device.id, device.name]));
  const expired = Boolean(pairing) && secondsLeft <= 0;

  return (
    <AppShell>
      <Hydrated />

      <section className="relative overflow-hidden border-b-2 border-line pb-7">
        <div
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full opacity-90 sm:h-64 sm:w-64"
          style={{
            background:
              "radial-gradient(rgba(11,10,18,0.5) 1.3px, transparent 1.5px) 0 0 / 6px 6px, var(--vermilion)",
          }}
          aria-hidden
        />
        <div className="flex items-center justify-between gap-3">
          <p className="kicker">自動 / automation</p>
          <span className="hidden font-mono text-[10px] uppercase tracking-[0.2em] text-muted sm:block">
            設定 — one switchboard
          </span>
        </div>
        <h1 className="display mt-3 max-w-2xl text-[clamp(2.7rem,8vw,5rem)] text-paper">
          Reading
          <br />
          <span className="text-sakura">sync.</span>
        </h1>
        <p className="mt-4 max-w-lg text-[13px] leading-relaxed text-muted">
          Your browsers ask this page what to do every time a chapter opens. Change a rule here and
          every connected browser follows it — no extension settings to hunt down.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className={`chip ${settings?.tracking_enabled ? "!border-vermilion !text-vermilion" : ""}`}>
            <span
              className={`h-1.5 w-1.5 rounded-full ${settings?.tracking_enabled ? "bg-vermilion" : "bg-muted"}`}
              aria-hidden
            />
            {settings?.tracking_enabled ? "Tracking on" : "Tracking paused"}
          </span>
          <span className="chip">
            {devices.length} {devices.length === 1 ? "browser" : "browsers"}
          </span>
          <span className="chip">
            {inbox.length} in inbox
          </span>
          {saving ? <span className="font-mono text-[9px] uppercase tracking-wide text-muted">Saving…</span> : null}
          {!saving && saved ? (
            <span className="font-mono text-[9px] uppercase tracking-wide text-vermilion">Saved</span>
          ) : null}
        </div>
      </section>

      {error ? (
        <div role="alert" className="mt-6 border-2 border-vermilion bg-vermilion/10 px-4 py-3 text-sm text-paper">
          {error}
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          className="mt-6 flex items-center justify-between gap-3 border-l-4 border-vermilion bg-ink-2 px-4 py-3 text-[12.5px] text-paper"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted hover:text-paper"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {loading || !settings ? (
        <div className="mt-7 grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      ) : (
        <>
          <div className="mt-7 grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
            <section className="panel cut-corner p-5" aria-labelledby="rules-heading">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-vermilion-deep">
                    Rules / 規則
                  </p>
                  <h2 id="rules-heading" className="display mt-1 text-2xl text-ink">
                    What gets sent
                  </h2>
                </div>
                <span
                  className="stamp"
                  style={{ color: settings.tracking_enabled ? "#2f6f45" : "#6f645b" }}
                >
                  {settings.tracking_enabled ? "Live" : "Paused"}
                </span>
              </div>

              <div className="mt-4 divide-y-2 divide-ink/15 border-y-2 border-ink/15">
                <SettingRow
                  title="Track my reading"
                  hint="When off, the script reads this setting and stops. Nothing is queued."
                >
                  <Toggle
                    label="Track my reading"
                    checked={settings.tracking_enabled}
                    onChange={(value) => void patch({ tracking_enabled: value })}
                  />
                </SettingRow>
                <SettingRow
                  title="Auto-add new series"
                  hint="Only when a title matches AniList exactly. Everything else waits in the inbox."
                >
                  <Toggle
                    label="Auto-add new series"
                    checked={settings.auto_add}
                    onChange={(value) => void patch({ auto_add: value })}
                  />
                </SettingRow>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-ink/60">
                    Wait before counting
                  </span>
                  <select
                    value={settings.dwell_seconds}
                    onChange={(event) => void patch({ dwell_seconds: Number(event.target.value) })}
                    className="mt-1.5 h-11 w-full border-2 border-ink bg-paper-2 px-2.5 text-[13px] text-ink outline-none focus:border-vermilion"
                  >
                    <option value={8}>8 seconds</option>
                    <option value={12}>12 seconds</option>
                    <option value={20}>20 seconds</option>
                    <option value={30}>30 seconds</option>
                    {![8, 12, 20, 30].includes(settings.dwell_seconds) ? (
                      <option value={settings.dwell_seconds}>{settings.dwell_seconds} seconds</option>
                    ) : null}
                  </select>
                </label>
                <label className="block">
                  <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-ink/60">
                    Scroll before counting
                  </span>
                  <select
                    value={settings.min_scroll_percent}
                    onChange={(event) =>
                      void patch({ min_scroll_percent: Number(event.target.value) })
                    }
                    className="mt-1.5 h-11 w-full border-2 border-ink bg-paper-2 px-2.5 text-[13px] text-ink outline-none focus:border-vermilion"
                  >
                    <option value={0}>Any scroll</option>
                    <option value={5}>5% of the chapter</option>
                    <option value={10}>10% of the chapter</option>
                    <option value={25}>25% of the chapter</option>
                    {![0, 5, 10, 25].includes(settings.min_scroll_percent) ? (
                      <option value={settings.min_scroll_percent}>
                        {settings.min_scroll_percent}% of the chapter
                      </option>
                    ) : null}
                  </select>
                </label>
              </div>

              <p className="mt-4 border-t-2 border-ink/20 pt-3 text-[11px] leading-relaxed text-ink/60">
                Chapter-level only. The script sends the chapter number and title — never a
                percentage, a scroll position, or a page image.
              </p>
            </section>

            <section className="panel-dark p-5" aria-labelledby="browsers-heading">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="kicker">端末 / browsers</p>
                  <h2 id="browsers-heading" className="display mt-1 text-2xl text-paper">
                    Connected
                  </h2>
                </div>
                <span className="chip">{devices.length} active</span>
              </div>

              {pairing ? (
                <div className="mt-4 border-2 border-dashed border-line-strong p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="kicker">Setup code</p>
                    <span className={`font-mono text-[10px] uppercase tracking-wide ${expired ? "text-vermilion" : "text-muted"}`}>
                      {expired ? "Expired" : `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(secondsLeft % 60).padStart(2, "0")}`}
                    </span>
                  </div>
                  <p className="mt-2 break-all font-mono text-3xl tracking-[0.16em] text-paper">
                    {pairing.code}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void copyCode()}
                      className="btn !px-3 !text-[11px]"
                    >
                      Copy code
                    </button>
                    <button
                      type="button"
                      onClick={() => void createCode()}
                      disabled={codeBusy}
                      className="btn !px-3 !text-[11px] disabled:opacity-60"
                    >
                      {expired ? "New code" : "Replace code"}
                    </button>
                  </div>
                  <ol className="mt-4 list-decimal space-y-1.5 pl-4 text-[11.5px] leading-relaxed text-muted">
                    <li>
                      Install{" "}
                      <a
                        href="https://www.tampermonkey.net/"
                        target="_blank"
                        rel="noreferrer"
                        className="text-paper underline decoration-vermilion decoration-2 underline-offset-2"
                      >
                        Tampermonkey
                      </a>{" "}
                      in this browser.
                    </li>
                    <li>
                      Install the{" "}
                      <a
                        href="/asura.user.js"
                        className="text-paper underline decoration-vermilion decoration-2 underline-offset-2"
                      >
                        Manhwa Shelf script
                      </a>
                      .
                    </li>
                    <li>Open an Asura chapter and paste this code into the panel.</li>
                  </ol>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void createCode()}
                  disabled={codeBusy}
                  className="btn btn-accent mt-4 w-full disabled:opacity-60"
                >
                  {codeBusy ? "Generating…" : "Connect a browser →"}
                </button>
              )}

              {devices.length === 0 ? (
                <p className="mt-4 border-t border-line pt-4 text-[12px] leading-relaxed text-muted">
                  No browsers yet. The script only works on Asura; Chrome mobile cannot run
                  userscripts, so use Firefox on Android or Safari with the Userscripts app.
                </p>
              ) : (
                <ul className="mt-4 space-y-2 border-t border-line pt-4">
                  {devices.map((device) => (
                    <li key={device.id} className="border border-line bg-ink/40 px-3 py-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-bold text-paper">{device.name}</p>
                          <p className="mt-0.5 font-mono text-[9px] uppercase tracking-wide text-muted">
                            {device.token_hint}… · seen <ClientTime iso={device.last_seen_at} compact />
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void revoke(device)}
                          disabled={busyDevice === device.id}
                          className={`shrink-0 font-mono text-[9px] uppercase tracking-[0.12em] disabled:opacity-60 ${
                            confirmRevoke === device.id
                              ? "text-vermilion"
                              : "text-muted hover:text-vermilion"
                          }`}
                        >
                          {busyDevice === device.id
                            ? "…"
                            : confirmRevoke === device.id
                              ? "Confirm"
                              : "Revoke"}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
            <section className="panel-dark p-5" aria-labelledby="sites-heading">
              <p className="kicker">対応 / coverage</p>
              <h2 id="sites-heading" className="display mt-1 text-2xl text-paper">
                Sites
              </h2>
              <div className="mt-3 space-y-3">
                {siteEntries.map(([site, enabled]) => {
                  const meta = SITE_META[site] ?? { label: site, host: "adapter in the script" };
                  return (
                    <div
                      key={site}
                      className="flex items-center justify-between gap-3 border-t border-line pt-3"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-bold text-paper">{meta.label}</p>
                        <p className="mt-0.5 font-mono text-[9px] uppercase tracking-wide text-muted">
                          {meta.host}
                        </p>
                      </div>
                      <Toggle
                        label={`Track on ${meta.label}`}
                        tone="dark"
                        checked={enabled}
                        onChange={(value) =>
                          void patch({ sites: { ...settings.sites, [site]: value } })
                        }
                      />
                    </div>
                  );
                })}
              </div>
              <p className="mt-4 border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
                A brand-new site needs a script update, not a toggle. This only enables adapters
                already shipped in the script.
              </p>
            </section>

            <section className="panel p-5" aria-labelledby="activity-heading">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-vermilion-deep">
                    記録 / last notes
                  </p>
                  <h2 id="activity-heading" className="display mt-1 text-2xl text-ink">
                    Activity
                  </h2>
                </div>
                <Link
                  href="/library"
                  className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/60 hover:text-ink"
                >
                  Shelf →
                </Link>
              </div>

              {activity.length === 0 ? (
                <p className="mt-4 text-[12.5px] on-paper-muted">
                  Nothing has arrived yet. Open a chapter on Asura after connecting a browser.
                </p>
              ) : (
                <ol className="mt-4 space-y-2.5">
                  {activity.map((row) => (
                    <li key={row.id} className="flex items-start gap-2.5">
                      <span
                        className="mt-0.5 inline-flex shrink-0 items-center border px-1.5 py-0.5 font-mono text-[8.5px] font-semibold uppercase tracking-[0.1em]"
                        style={{
                          color: STATUS_COLOR[row.status] ?? "#6f645b",
                          borderColor: STATUS_COLOR[row.status] ?? "#6f645b",
                        }}
                      >
                        {row.status}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-semibold text-ink">
                          {row.detail ?? row.site}
                        </p>
                        <p className="font-mono text-[9px] uppercase tracking-wide text-ink/50">
                          {row.site}
                          {row.chapter ? ` · ch ${row.chapter}` : ""}
                          {row.device_id && deviceNames.get(row.device_id)
                            ? ` · ${deviceNames.get(row.device_id)}`
                            : ""}{" "}
                          · <ClientTime iso={row.received_at} compact />
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          <section className="panel mt-4 p-5" aria-labelledby="inbox-heading">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-vermilion-deep">
                  未確認 / review inbox
                </p>
                <h2 id="inbox-heading" className="display mt-1 text-2xl text-ink">
                  Unmatched notes
                </h2>
              </div>
              <span className="stamp" style={{ color: inbox.length ? "#8a5a0f" : "#2f6f45" }}>
                {inbox.length ? `${inbox.length} waiting` : "Inbox zero"}
              </span>
            </div>

            {inbox.length === 0 ? (
              <p className="mt-4 text-[12.5px] on-paper-muted">
                Every note found its title. New series land here unless auto-add is on.
              </p>
            ) : (
              <ul className="mt-4 divide-y-2 divide-ink/15 border-y-2 border-ink/15">
                {inbox.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-bold text-ink">{item.title}</p>
                      <p className="font-mono text-[9px] uppercase tracking-wide text-ink/50">
                        {item.site} · chapter {item.chapter} · <ClientTime iso={item.created_at} compact />
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void resolveInbox(item, "add")}
                        disabled={busyInbox === item.id}
                        className="btn btn-paper !px-3 !text-[11px] disabled:opacity-60"
                      >
                        {busyInbox === item.id ? "Adding…" : "Add via AniList"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void resolveInbox(item, "dismiss")}
                        disabled={busyInbox === item.id}
                        className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink/50 hover:text-vermilion-deep disabled:opacity-60"
                      >
                        Dismiss
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel-dark mt-4 p-5" aria-labelledby="how-heading">
            <p className="kicker">しくみ / how it connects</p>
            <h2 id="how-heading" className="display mt-1 text-2xl text-paper">
              Three pieces
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {[
                {
                  index: "01",
                  title: "The script",
                  body: "Runs only on Asura chapter pages. It reads the URL, waits until you have actually read, then sends one small note.",
                },
                {
                  index: "02",
                  title: "The API",
                  body: "Checks the device token, collapses retries by event id, and matches the series by saved key or exact title. Never a guess.",
                },
                {
                  index: "03",
                  title: "The shelf",
                  body: "Furthest chapter wins. The bookmark updates and the diary gains one row; lower chapters never move it backwards.",
                },
              ].map((step) => (
                <div key={step.index} className="border-t-2 border-vermilion pt-3">
                  <span className="font-mono text-[9px] tracking-[0.2em] text-vermilion">{step.index}</span>
                  <p className="mt-1 text-[12.5px] font-bold text-paper">{step.title}</p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{step.body}</p>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </AppShell>
  );
}

function SettingRow({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <p className="text-[13px] font-bold text-ink">{title}</p>
        <p className="mt-0.5 text-[11.5px] leading-relaxed on-paper-muted">{hint}</p>
      </div>
      {children}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  tone = "paper",
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  tone?: "paper" | "dark";
}) {
  const track =
    tone === "paper"
      ? checked
        ? "border-ink bg-vermilion"
        : "border-ink/35 bg-ink/10"
      : checked
        ? "border-vermilion bg-vermilion/20"
        : "border-line-strong bg-ink/60";
  const knob =
    tone === "paper" ? "bg-ink" : checked ? "bg-vermilion" : "bg-muted";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="flex min-h-[44px] shrink-0 items-center gap-2"
    >
      <span className={`relative inline-flex h-6 w-11 items-center border-2 transition-colors ${track}`}>
        <span
          className={`absolute top-[3px] h-3.5 w-3.5 transition-all ${checked ? "left-[23px]" : "left-[3px]"} ${knob}`}
          aria-hidden
        />
      </span>
      <span
        className={`font-mono text-[9px] font-semibold uppercase tracking-[0.14em] ${
          tone === "paper" ? "text-ink/60" : "text-muted"
        }`}
      >
        {checked ? "On" : "Off"}
      </span>
    </button>
  );
}
