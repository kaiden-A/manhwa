# Architecture

## Shape

```
Browser
  │
  ├─ Next.js app (client/)  ── /backend/:path* rewrite ──▶  FastAPI (server/)
  │      React 19, Tailwind 4                                  SQLAlchemy 2
  │      Sakuga custom elements                                AniList client (httpx)
  │                                                                │
  ├─ Tampermonkey userscript (Asura only) ── Bearer token ─────────┤
  │      URL parser, dwell guard, retry outbox                     │
  │                                                                ▼
  │                                                        SQLite (dev fallback)
  │                                                        Postgres (current)
  ▼
AniList GraphQL API (metadata only, server side)
```

One web app, one API, one database. No Redis, no broker, no queue, no second service. Everything is
synchronous and requests finish in well under a second.

## Why each piece exists

| Piece | What it is | Why it is here |
|---|---|---|
| **Next.js 16** | The UI: App Router, server-rendered shell, client pages for live data. | Mobile-first UI with fast navigation and one deployable. |
| **FastAPI** | The only thing that talks to the database and AniList. | Typed request/response models, readable errors, easy tests. |
| **SQLAlchemy 2** | Maps Python objects to tables. | Keeps the rules (progress, history) in Python, not scattered SQL. |
| **Neon Postgres** | The current database (via `server/.env`). | Real Postgres with scale-to-zero; the same code can deploy unchanged. |
| **SQLite** | Zero-setup fallback when `DATABASE_URL` is absent. | A fresh checkout runs without installing Postgres. |
| **AniList GraphQL** | Metadata provider. | Covers, titles, genres, chapter counts without scraping a reading site. |
| **Argon2id + server sessions** | Password hashing and login sessions. | The API is on a public URL; a hash and a revocable session row are the minimum. |
| **TanStack-free client state** | `useState` + one `lib/api.ts` fetch layer. | Small enough that a data library would add cost without benefit. |
| **Sakuga VFX** | Custom-element controls with springs and canvas effects. | The requested interaction language: controls react like anime cuts. |

## Boundaries

- The browser never calls AniList directly. `client/lib/api.ts` is the only fetch layer, and every
  call goes to `/backend/*`, which Next rewrites to FastAPI (`/api/*`).
- The server never scrapes a reading site. The userscript sees the page the browser already loaded and
  sends only the series slug, title, chapter and progress guard. The API never requests Asura.
- Device routes authenticate with a hashed bearer token; the web app's session cookie is never used
  for ingestion. A revoked device loses access on its next request.
- Business rules live in `server/app/services/`. Routers validate and translate; they do not decide
  what a chapter means.
- The Sakuga controls own their animation only. They emit `change` and never call the API; the page
  decides what to save.

## Sakuga integration: the three traps

React 19 and custom elements do not cooperate the way plain DOM does. The wrapper in
`client/components/sakuga/controls.tsx` handles both explicitly:

1. **Attributes, not properties.** React assigns a JS property on a custom element; it does not set an
   attribute. The component reads attributes, so the wrapper sets them with `setAttribute` in an
   effect. Without this, `tracked` never appears and the button never changes.
2. **Native events, not React props.** `onChange` on a custom element was not delivered reliably. The
   wrapper attaches `addEventListener("change", …)` to a ref and keeps the newest handler in a ref, so
   re-renders never leave a stale callback.
3. **A getter-only `value` is a trap.** Defining `get value()` on a custom element makes React's
   property assignment throw (`Cannot set property value`). The components keep an internal method
   (`chapter()`) and let the attribute be the single source of truth.

## Login and sessions

- One owner. The account is created on first start from `EMAIL`; `PASSWORD` is hashed with Argon2id
  (time cost 3, 64 MiB, parallelism 4) and then only the hash exists.
- Login is `POST /api/auth/login`. A wrong email and a wrong password return the same message, and an
  unknown email still pays the hashing cost, so timing does not reveal which accounts exist.
- Five failed attempts lock the account for 15 minutes. `python -m app.cli unlock` clears it.
- A successful login creates a `sessions` row with a random 256-bit token; the cookie carries the raw
  token and the database stores only its SHA-256 hash. `HttpOnly`, `SameSite=Lax`, 30 days.
- Every private route depends on `current_user`, which resolves the cookie against the session row.
  `client/proxy.ts` only checks that a cookie exists and redirects to `/login`; it is a UX guard, not
  authorization.
- `COOKIE_SECURE=true` must be set when the app is served over HTTPS.

## Reading detection (userscript + device tokens)

The reading site is never crawled. A userscript runs in the browser tab the reader already opened and
sends one small note per chapter.

```
Asura chapter page
  └─ userscript (client/public/asura.user.js)
       ├─ parse /comics/<slug>-<id>/chapter/<n>          → series key + chapter
       ├─ read the page for the title and scroll signal
       ├─ wait for dwell_seconds + min_scroll_percent
       └─ POST /api/reading  (Authorization: Bearer <device token>)
             ├─ 401 if the device was revoked
             ├─ unique event_id → retries cannot double-count
             ├─ series_keys → exact title/alias → optional exact AniList add
             ├─ apply_progress: furthest chapter wins, diary row only when it moves
             └─ unmatched → pending_readings (the review inbox)
```

- **URL-first.** The chapter number and series key come from the URL. The DOM supplies the title and
  the progress guard only; a layout change cannot corrupt the chapter number.
- **Settings are server-side.** The script fetches `GET /api/userscript/config` on each chapter open.
  The web app writes `automation_settings`; there is no push channel into Tampermonkey and no
  per-extension settings screen.
- **Device auth, not cookies.** The script uses a revocable bearer token obtained by exchanging a
  six-character pairing code. Only the token's SHA-256 hash is stored. The session cookie is not sent
  to a third-party origin.
- **Milestones are chapter-level.** There is no percentage column and no scroll-offset storage. The
  resume point is a chapter number; a lower chapter never moves it backwards.
- **No background work.** The browser is the queue: notes sit in Tampermonkey storage and retry with
  the same `event_id`. The server has no scheduler, worker, or polling loop.

## Styling

- Tailwind 4 for layout and utilities. Design tokens live in `app/globals.css` as CSS variables
  (`--bg`, `--ink`, `--accent`, …) and are exposed to Tailwind through `@theme inline`.
- Dark-first: warm near-black surfaces, coral and rose accents, cream text, Anton for display, Inter
  for body, IBM Plex Mono for numbers and labels, Zen Kaku Gothic New for Japanese labels.
- `overflow-x: clip` on `html`/`body` keeps fixed glows and blurred covers from widening a phone.
- Effects respect `prefers-reduced-motion` through Sakuga's core and a global reduced-motion rule.

## Serverless path

The current design is already compatible with Cloud Run:

- No in-process state: every request opens a session and closes it.
- No background loops. The browser is the queue: notes wait in Tampermonkey storage and retry with the
  same `event_id`. There is no cron, worker or scheduler to run in the cloud.
- Database work is a handful of small queries; the schema is provider-neutral.
- Deploying means: Postgres (`DATABASE_URL`), `API_URL` for the Next rewrite, Cloud Run for both
  halves, and a shared memory/caching decision for any future scheduled work.

## Known limits

- The dev database is one Neon Postgres instance (pooler URL, `sslmode=require`). SQLite remains the
  fallback when `DATABASE_URL` is not set.
- Schema creation uses `Base.metadata.create_all` at startup. Alembic is the next infrastructure step
  before any schema change ships.
- AniList rate-limits (about 30 requests/minute). Search is 1 request; add reuses search results.
- Covers are hot-linked from AniList's CDN with `referrerPolicy="no-referrer"`.
- `server/.env` holds `DATABASE_URL` and the owner `EMAIL`. `PASSWORD` is bootstrap-only: it becomes a
  hash on the first start and should then be removed. `python -m app.cli set-password` changes it.
- The userscript is served from `client/public/asura.user.js`. A deployed API needs its origin added to
  `@connect` and typed into the script's setup panel; localhost is the default.
