# Architecture

## Shape

```
Browser
  │
  ├─ Next.js app (client/)  ── /backend/:path* rewrite ──▶  FastAPI (server/)
  │      React 19, Tailwind 4                                  SQLAlchemy 2
  │      Sakuga custom elements                                AniList client (httpx)
  │                                                                │
  │                                                                ▼
  │                                                        SQLite (dev default)
  │                                                        Postgres (one setting)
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
| **TanStack-free client state** | `useState` + one `lib/api.ts` fetch layer. | Small enough that a data library would add cost without benefit. |
| **Sakuga VFX** | Custom-element controls with springs and canvas effects. | The requested interaction language: controls react like anime cuts. |

## Boundaries

- The browser never calls AniList directly. `client/lib/api.ts` is the only fetch layer, and every
  call goes to `/backend/*`, which Next rewrites to FastAPI (`/api/*`).
- The server never scrapes a reading site. Phase 1 only reads AniList's public GraphQL API.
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

## Styling

- Tailwind 4 for layout and utilities. Design tokens live in `app/globals.css` as CSS variables
  (`--bg`, `--ink`, `--accent`, …) and are exposed to Tailwind through `@theme inline`.
- Dark-first: warm near-black surfaces, coral and rose accents, cream text, Space Grotesk for display,
  Inter for body, IBM Plex Mono for numbers and labels.
- `overflow-x: clip` on `html`/`body` keeps fixed glows and blurred covers from widening a phone.
- Effects respect `prefers-reduced-motion` through Sakuga's core and a global reduced-motion rule.

## Serverless path

The current design is already compatible with Cloud Run:

- No in-process state: every request opens a session and closes it.
- No background loops. The next phase adds a browser-triggered event endpoint; no polling.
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
- `server/.env` holds `DATABASE_URL` and the owner `EMAIL`. `PASSWORD` is reserved for the login phase
  and is not read by the API yet.
