# Roadmap

Each phase ends with something that works, not a mockup.

## Phase 1 — Foundation (in progress)

- [x] Product spec, scope, and the "last chapter read" rule.
- [x] Database entities and relationships (`manhwa`, `library_entries`, `reading_events`, `users`).
- [x] Metadata source: AniList (Korean manhwa only).
- [x] Project structure: `client/`, `server/`, `docs/`.
- [x] Basic FastAPI backend: search, add, library, entry, progress, history, stats, health.
- [x] Basic Next.js frontend: Today, Library, Discover, Title; Sakuga controls.
- [x] **Milestone: search → add → see info → manage status.**
- [x] Database on Neon Postgres via `server/.env` (SQLite fallback still works).
- [x] Login: single owner, Argon2id password, server sessions, lockout, sign-out.
- [ ] Alembic migrations.

## Phase 2 — Reading detection

- [x] Decide the detection approach: **URL-first**. Asura URLs carry the series key and chapter.
- [ ] Verify the Asura chapter DOM live and tighten the title/scroll selectors.
- [x] First supported environment: Asura Scans in a browser userscript.
- [x] Device tokens (hashed, revocable) separate from login sessions.
- [x] `POST /reading` with validation, idempotent event ids, and an ingest log.
- [x] Matching: saved provider key → exact title/alias → review inbox. Never guess.
- [x] Progress rules: chapter-level, furthest wins, history append-only.
- [x] Userscript: dwell + scroll guard, outbox retry, final send on page hide.
- [x] Server-side settings, pairing codes, connected-browser list, review inbox.
- [x] Automation monitor: last event per browser, activity log, unmatched inbox.

Asura's Terms restrict automated access. The design is browser-side only: it reads the page the
browser already loaded and sends events to our API. The server never requests Asura.

## Phase 3 — Reading history

- [ ] History timeline with sources and corrections.
- [ ] Manual corrections as new events (the original stays visible).
- [ ] Rebuild a resume point by replaying events.
- [ ] Dashboard progress that follows automatically.

## Phase 4 — Chapter context (optional, no reminders)

- [ ] Record released chapters per title for context only.
- [ ] Newly discovered ≠ newly released; labels and sources are preserved.
- [ ] Unread counts as a derived display, never an email trigger.

## Phase 5 — Email notifications (only if wanted later)

- [ ] Opt-in email, off by default.
- [ ] Publication status changes and automation failures.

## Phase 6 — Polish

- [ ] Monthly stats, most-read genres, completed/dropped counts.
- [ ] Collections and better discovery.
- [ ] Automation monitor refinements.
- [ ] Recommendations only after tracking is reliable.

## Infrastructure backlog

- [ ] Alembic before the next schema change.
- [ ] Postgres for development via `docker-compose.yml`.
- [ ] Cloud Run deploy + Neon; `API_URL` for the Next rewrite.
- [ ] Tests: progress rules, matching order, idempotent ingest.
