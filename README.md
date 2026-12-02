# Manhwa Shelf

A personal manhwa tracker, built to answer one question well: **where did I stop?**

Dark, mobile-first, anime-inspired. Search AniList for a manhwa, put it on your shelf, and keep a
resume point per title. New-chapter reminders are deliberately not part of the product.

![Dashboard](./docs/media/today.png)

![Library shelf](./docs/media/library.png)

The library is a physical shelf: each book is a title, its spine shows the chapter and status, and
clicking one tips it forward from the bottom edge before opening the title page. The shell is
full-bleed — the sidebar sits on the left edge and the shelf runs to the right edge.

## What works now

| Screen | Does |
|---|---|
| **Login** | Single-owner sign-in, Argon2id password, 30-day server session, lockout after five failures |
| **Today** | Continue reading, stat tiles, currently reading, 7-day rhythm, recent log, recent shelf |
| **Library** | Status filters, title search, sorting, covers, last chapter, relative time |
| **Discover** | AniList search (Korean manhwa), genres, score, one-click Track |
| **Title** | Synopsis, genres, chapter stepper, reading status, append-only chapter log |
| **Settings** | Automation rules, browser pairing, review inbox, activity log (parallel work, loads under login) |
| **Settings** | Reading sync on/off, auto-add, dwell + scroll guards, site coverage, connected browsers, pairing, review inbox, activity |

Sakuga VFX provides the interaction language: `<sakuga-track>`, `<sakuga-status>`,
`<sakuga-stepper>`, and `<sakuga-search>` are real controls that spring, overshoot, and throw ink
effects when used.

## Requirements

- Node 20+ (built on Node 26)
- Python 3.12+
- Chrome or any modern browser
- Tampermonkey or Violentmonkey for reading sync (optional; Asura only today)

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
EMAIL=<owner email>        # the account identity
PASSWORD=<initial password> # used once, then hashed; remove it after first start
COOKIE_SECURE=false         # set true when served over HTTPS
```

The URL may be a plain `postgresql://` string; the app adds the `psycopg` driver for SQLAlchemy.

### Account and session

On the first start, the API creates the owner from `EMAIL` and hashes `PASSWORD` with Argon2id. After
that the password lives only as a hash; delete `PASSWORD` from `server/.env`.

```bash
# from server/, with the venv active
python -m app.cli set-password      # change password, signs out every device
python -m app.cli unlock            # clear a lockout after five failures
python -m app.cli revoke-sessions   # sign out every device
```

The session cookie is `HttpOnly`, `SameSite=Lax`, valid for 30 days, and only its SHA-256 hash is
stored in the `sessions` table. `client/proxy.ts` only checks that a cookie exists; FastAPI checks the
session row on every private request.

To use Postgres locally instead, copy `server/.env.example` to `server/.env`, set the commented
`DATABASE_URL`, and start the database with `docker compose up -d`.

### Individual halves

```bash
npm run dev:web   # Next.js only
npm run dev:api   # FastAPI only
```

### Reading sync

Read on Asura with a userscript; the shelf updates itself. The web app is the switchboard:
one settings row per owner, which every connected browser asks for on the next chapter.

1. Start both halves and sign in.
2. **Settings → Connect a browser** → copy the six-character code.
3. Install Tampermonkey, then install `http://localhost:3000/asura.user.js`.
4. Open an Asura chapter, paste the code into the panel.

The script sends one note per chapter after you have actually read for a moment. There is no
percentage tracking and no scroll-offset storage: it records the chapter you are on, and the furthest
chapter wins. Unknown titles wait in the review inbox unless auto-add is on. See
[`docs/USERSCRIPT.md`](./docs/USERSCRIPT.md) for install options, limits, and troubleshooting.

![Reading sync settings](./docs/media/settings.png)

## Project layout

```
manhwa-tracker/
├─ client/                 Next.js 16 + React 19 + Tailwind 4
│  ├─ app/                 routes: / (Today), /library, /discover, /title/[id], /settings, /login
│  ├─ components/
│  │  ├─ sakuga/           React wrappers for the custom elements
│  │  ├─ layout/           AppShell, hydration marker
│  │  ├─ settings/         automation, devices, pairing, inbox
│  │  ├─ auth/             login
│  │  ├─ ui/               Cover, badges, cards, empty state, skeleton
│  │  └─ today|library|discover|title/
│  ├─ lib/                 api client, types, formatting
│  └─ public/
│     ├─ sakuga/           core.js + the four control scripts
│     └─ asura.user.js     the reading-sync userscript
├─ server/                 FastAPI + SQLAlchemy 2 + AniList client
│  └─ app/
│     ├─ models.py         users, manhwa, library_entries, reading_events, devices, ingest
│     ├─ schemas.py        request/response models
│     ├─ routers/          auth, discover, library, stats, automation
│     └─ services/         anilist metadata, library rules, ingest matching, devices
├─ docs/                   product spec, architecture, database, roadmap, userscript
└─ docker-compose.yml      optional local Postgres
```

## Design notes

- **Dark-first tokens** live in `client/app/globals.css`. Coral `#ff4b2b` is the signal colour; cream
  `#f2ead8` is the text; Anton / Inter / IBM Plex Mono / Zen Kaku Gothic New carry the type.
- **Sakuga controls** keep their own shadow DOM and animation. React sets their attributes and listens
  for `change` explicitly, because React does neither for custom elements by default
  (see `docs/ARCHITECTURE.md`, "the three traps").
- **One fetch layer.** `client/lib/api.ts`. Pages never call `fetch` directly.
- **One copy of the rules.** Chapter clamping, status transitions, history writes, and ingest matching
  live in `server/app/services/`. Routers validate and translate.

## API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Health check |
| `POST` | `/api/auth/login` | Sign in; sets the session cookie |
| `GET` | `/api/auth/me` | Current owner |
| `POST` | `/api/auth/logout` | End this session |
| `POST` | `/api/auth/logout-all` | End every session |
| `GET` | `/api/discover/search?q=` | AniList search, Korean manhwa only |
| `POST` | `/api/discover/add` | Add a title (idempotent per user + title) |
| `GET` | `/api/library?q=&status=&sort=` | Shelf with counts |
| `GET` | `/api/library/{id}` | One entry |
| `PATCH` | `/api/library/{id}` | Status / notes |
| `PATCH` | `/api/library/{id}/progress` | Last chapter (writes an event) |
| `GET` | `/api/library/history` | Reading events |
| `GET` | `/api/stats` | Counts, chapters, streak, weekly activity |
| `GET` / `PATCH` | `/api/settings` | Automation rules (owner) |
| `GET` | `/api/devices` | Connected browsers (owner) |
| `POST` | `/api/devices/pairing-code` | Six-character setup code (owner) |
| `POST` | `/api/devices/pair` | Exchange code for a device token (public, single use) |
| `DELETE` | `/api/devices/{id}` | Revoke a browser (owner) |
| `POST` | `/api/devices/test` | Test note from a connected browser (device) |
| `GET` | `/api/userscript/config` | Settings for one device (device) |
| `POST` | `/api/reading` | Idempotent chapter note (device) |
| `GET` | `/api/inbox` | Unmatched notes (owner) |
| `POST` | `/api/inbox/{id}/add` | Resolve one through AniList (owner) |
| `DELETE` | `/api/inbox/{id}` | Dismiss one (owner) |
| `GET` | `/api/automation/activity` | Recent ingest log (owner) |

## Docs

- [`docs/PRODUCT_SPEC.md`](./docs/PRODUCT_SPEC.md) — the agreed product and its rules
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — the stack, boundaries, and Sakuga integration
- [`docs/DATABASE_DESIGN.md`](./docs/DATABASE_DESIGN.md) — tables, relationships, and why
- [`docs/USERSCRIPT.md`](./docs/USERSCRIPT.md) — install, pairing, and troubleshooting
- [`docs/ROADMAP.md`](./docs/ROADMAP.md) — phases and what is next

## Not built yet

Alembic migrations, deeper automation monitoring, email, and an iOS userscript-manager shim.
Nothing is imported from the previous tracker; this is a fresh start.
