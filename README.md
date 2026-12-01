# Manhwa Shelf

A personal manhwa tracker, built to answer one question well: **where did I stop?**

Dark, mobile-first, anime-inspired. Search AniList for a manhwa, put it on your shelf, and keep a
resume point per title. New-chapter reminders are deliberately not part of the product.

![Dashboard](./docs/media/today.png)

## What works now

| Screen | Does |
|---|---|
| **Today** | Continue reading, stat tiles, currently reading, 7-day rhythm, recent log, recent shelf |
| **Library** | Status filters, title search, sorting, covers, last chapter, relative time |
| **Discover** | AniList search (Korean manhwa), genres, score, one-click Track |
| **Title** | Synopsis, genres, chapter stepper, reading status, append-only chapter log |

Sakuga VFX provides the interaction language: `<sakuga-track>`, `<sakuga-status>`,
`<sakuga-stepper>`, and `<sakuga-search>` are real controls that spring, overshoot, and throw ink
effects when used.

## Requirements

- Node 20+ (built on Node 26)
- Python 3.12+
- Chrome or any modern browser

## Run it

```bash
# 1. Install everything
npm run install:all

# 2. Start the API and the web app together
npm run dev
```

Open <http://localhost:3000>. The API runs on <http://127.0.0.1:8000> and the web app rewrites
`/backend/*` to it.

## Configuration

The API reads `server/.env` (gitignored). Point `DATABASE_URL` at Neon Postgres, or leave it unset to
use the local SQLite file:

```ini
DATABASE_URL=postgresql://<user>:<password>@<host>/<db>?sslmode=require
EMAIL=<owner email>        # used as the owner identity; login comes next
```

The URL may be a plain `postgresql://` string; the app adds the `psycopg` driver for SQLAlchemy.
`PASSWORD` in that file is reserved for the login phase and is not read yet.

To use Postgres locally instead, copy `server/.env.example` to `server/.env`, set the commented
`DATABASE_URL`, and start the database with `docker compose up -d`.

### Individual halves

```bash
npm run dev:web   # Next.js only
npm run dev:api   # FastAPI only
```

## Project layout

```
manhwa-tracker/
├─ client/                 Next.js 16 + React 19 + Tailwind 4
│  ├─ app/                 routes: / (Today), /library, /discover, /title/[id]
│  ├─ components/
│  │  ├─ sakuga/           React wrappers for the custom elements
│  │  ├─ layout/           AppShell, hydration marker
│  │  ├─ ui/               Cover, badges, cards, empty state, skeleton
│  │  └─ today|library|discover|title/
│  ├─ lib/                 api client, types, formatting
│  └─ public/sakuga/       core.js + the four control scripts
├─ server/                 FastAPI + SQLAlchemy 2 + AniList client
│  └─ app/
│     ├─ models.py         users, manhwa, library_entries, reading_events
│     ├─ schemas.py        request/response models
│     ├─ routers/          discover, library, stats
│     └─ services/         anilist metadata, library rules
├─ docs/                   product spec, architecture, database, roadmap
└─ docker-compose.yml      optional local Postgres
```

## Design notes

- **Dark-first tokens** live in `client/app/globals.css`. Coral `#ff6242` is the signal colour; cream
  `#f3eee7` is the text; Space Grotesk / Inter / IBM Plex Mono carry the type.
- **Sakuga controls** keep their own shadow DOM and animation. React sets their attributes and listens
  for `change` explicitly, because React does neither for custom elements by default
  (see `docs/ARCHITECTURE.md`, "the three traps").
- **One fetch layer.** `client/lib/api.ts`. Pages never call `fetch` directly.
- **One copy of the rules.** Chapter clamping, status transitions, and history writes live in
  `server/app/services/library.py`.

## API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Health check |
| `GET` | `/api/discover/search?q=` | AniList search, Korean manhwa only |
| `POST` | `/api/discover/add` | Add a title (idempotent per user + title) |
| `GET` | `/api/library?q=&status=&sort=` | Shelf with counts |
| `GET` | `/api/library/{id}` | One entry |
| `PATCH` | `/api/library/{id}` | Status / notes |
| `PATCH` | `/api/library/{id}/progress` | Last chapter (writes an event) |
| `GET` | `/api/library/history` | Reading events |
| `GET` | `/api/stats` | Counts, chapters, streak, weekly activity |

## Docs

- [`docs/PRODUCT_SPEC.md`](./docs/PRODUCT_SPEC.md) — the agreed product and its rules
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — the stack, boundaries, and Sakuga integration
- [`docs/DATABASE_DESIGN.md`](./docs/DATABASE_DESIGN.md) — tables, relationships, and why
- [`docs/ROADMAP.md`](./docs/ROADMAP.md) — phases and what is next

## Not built yet

Login, Alembic migrations, the Asura reading-detection userscript, the automation monitor, and email.
Nothing is imported from the previous tracker; this is a fresh start.
