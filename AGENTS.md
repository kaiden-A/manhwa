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
python -m app.cli set-password   # from server/, with the venv active
python -m app.cli unlock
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
- Detection is **URL-first**: parse `/comics/<slug>-<id>/chapter/<n>` for title and chapter; the page
  only supplies the title and the dwell/scroll guard.
- Ingest rules live in `server/app/services/ingest.py`: saved `(site, series_key)` → exact normalised
  title/alias → optional exact AniList add → review inbox. Never fuzzy-match.
- `apply_progress` is **furthest-wins**: a lower chapter must never move `last_chapter` backwards, and
  the diary gets a row only when the bookmark actually moves.
- `POST /api/reading` is idempotent on `event_id` (unique in `ingest_log`). Retries reuse the id.
- Device routes authenticate with a Bearer token, never the login cookie. Only the token hash is stored;
  pairing codes are six characters, single-use, and expire in ten minutes.
- Automation settings live in `automation_settings` and are edited only by the web app. `PATCH` bumps
  `config_version`; the userscript fetches its orders. There is no push channel into Tampermonkey.
- Login: passwords are Argon2id hashes only. Session tokens are random and stored as SHA-256 hashes;
  the cookie is `HttpOnly`, `SameSite=Lax`. Every private route depends on `current_user`.
- `client/proxy.ts` is a cookie-presence guard only; it is not authorization.
- `PASSWORD` in `server/.env` is bootstrap-only. After the first start it should be removed; use
  `python -m app.cli set-password` to change it.

## Style

- Tailwind utilities for layout; design tokens in `client/app/globals.css` (`--bg`, `--ink`,
  `--accent`, …).
- Dark-first. Coral is the only signal accent; gold is for scores; green for completed.
- Touch targets at least 44px; the app must never scroll sideways on a 390px viewport.
- Motion respects `prefers-reduced-motion`; Sakuga already drops effects when it is set.
- Numbers and small labels use the mono face; headings use Anton (display), body uses Inter, Japanese
  labels use Zen Kaku Gothic New.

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
