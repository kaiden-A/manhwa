# AGENTS.md — Manhwa Shelf

Personal manhwa tracker. Read `docs/ARCHITECTURE.md` before changing the Sakuga layer; it records two
React 19 custom-element traps that cost real time.

## Commands

```bash
npm run install:all   # install client + server deps
npm run dev           # API on 8000 + web on 3000
npm run dev:web       # Next only
npm run dev:api       # FastAPI only
npm run typecheck     # tsc --noEmit in client
npm run build         # next build
```

Server tests (when added): `server\.venv\Scripts\python.exe -m pytest server\tests`.

## Invariants

- `client/lib/api.ts` is the only fetch layer. Every call goes to `/backend/*`, rewritten in
  `next.config.ts`.
- Routers validate and translate. Rules (progress, status transitions, history) live in
  `server/app/services/`.
- `library_entries.last_chapter` is the resume point. It is not "latest release".
- `reading_events` is append-only. Never update or delete a reading event; corrections add rows.
- `PATCH /library/{id}/progress` writes the entry and its event in one transaction.
- Adding a title is idempotent per `(user, manhwa)`; `created: false` is success, not an error.
- Provider metadata is filtered to real columns before insert.
- Sakuga wrappers set attributes with `setAttribute` and listen with `addEventListener`. Do not pass
  `onChange` or state props directly to the custom elements.
- No server-side crawling of reading sites. Reading events are browser-side only.

## Style

- Tailwind utilities for layout; design tokens in `client/app/globals.css` (`--bg`, `--ink`,
  `--accent`, …).
- Dark-first. Coral is the only signal accent; gold is for scores; green for completed.
- Touch targets at least 44px; the app must never scroll sideways on a 390px viewport.
- Motion respects `prefers-reduced-motion`; Sakuga already drops effects when it is set.
- Numbers and small labels use the mono face; headings use Space Grotesk.

## Gotchas

- React 19 assigns properties on custom elements; components read attributes. The wrapper in
  `components/sakuga/controls.tsx` is the bridge — do not "simplify" it away.
- A getter named `value` on a custom element throws when React assigns it. Use a method
  (`chapter()`) and keep the attribute as the source of truth.
- `overflow-x: clip` on `html`/`body` is load-bearing on phones; fixed glows and blurred covers
  otherwise widen the visual viewport.
- `next dev` can serve stale CSS after many HMR edits. If a CSS change "doesn't apply", restart the
  dev server before debugging the rule.
- AniList rate-limits around 30 requests/minute. Search is one request; add reuses search metadata to
  avoid a second one.
- SQLite is the dev default; it is single-writer. Do not add concurrent writers expecting Postgres
  behaviour.
