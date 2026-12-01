# Manhwa Shelf — product spec

A personal manhwa tracker. The long-term goal is that you read normally and the shelf keeps itself
up to date. This document records only the decisions that are agreed; open questions stay listed as
open.

## Product vision

A mobile-first reading companion that remembers **where you stopped** and lets you browse a clean,
anime-inspired shelf. Automation exists to remove manual bookkeeping, not to replace reading.

The user intervenes only when: a title cannot be identified, a chapter cannot be identified
confidently, a match is wrong, or they want to correct their own progress.

## Decisions

| Area | Decision |
|---|---|
| Reading environment | Mobile first; desktop supported. Mostly Chrome. |
| Adding titles | Manual search first; automatic discovery later. |
| Visual direction | Dark-first, cinematic, anime-inspired; not an admin dashboard. |
| Automation | Almost everything automatic, but **no new-chapter reminders**. |
| Chapter information | Multiple sources eventually; AniList today. |
| Scope | Personal, single user. Not multi-user. |
| Language | English titles and reading. |
| Notifications | Email only; no phone push. Added after the core works. |
| Architecture | Serverless; work happens on triggers, not a constant polling connection. |
| Login | Local single-owner login (built). No Zitadel, no email codes. |
| Main reading site | Asura Scans (`asuracomic.net`), read in the browser, with other sites possible later. |
| Old data | Nothing to import. This is a fresh start. |

## The product rule that shaped the build

The user reads in bursts — sometimes a few months apart — and does not want reminders about new
chapters. What matters is **the last chapter read**, so the shelf keeps a resume point per title and
never treats "latest chapter" as the figure that counts. New chapters may still be recorded later for
context, but they never drive notifications.

## Features

### Dashboard (built)
- Continue reading: the title most recently read, with its chapter stepper.
- Stat tiles: reading, completed, chapters completed, current streak.
- Currently reading row with inline steppers.
- Last-7-days reading rhythm and a recent reading log.
- Recently shelved grid.

### Personal library (built)
- Covers, titles, status, last chapter, and relative last-read time.
- Filter by status, search by title, sort by last read / recently added / title / progress.
- Statuses: Reading, Re-reading, On Hold, Completed, Dropped, Plan to Read.

### Discover (built)
- Search AniList for Korean manhwa (search is filtered to `countryOfOrigin: KR`).
- Metadata: English, romaji, and native titles; cover; description; genres; publication status;
  chapter count; average score.
- Add to shelf with one Sakuga "Track" control. Adding reuses the metadata already fetched, so one
  search costs one AniList request.

### Title page (built)
- Hero with cover, synopsis, genres, status, score.
- "Where you left off": chapter stepper, completion percentage, time since last read.
- Reading-status control.
- Append-only chapter log for that title.

### Automatic reading detection (built)
- **URL-first.** Asura URLs carry the series key and chapter
  (`/comics/<slug>-<id>/chapter/<n>`); the script parses those instead of scraping the page.
- The page supplies the title and the **dwell/scroll guard**: it confirms you actually read, so
  opening a chapter alone does not count. It never sends a scroll position or a page image.
- Userscript for Asura Scans running in Tampermonkey / Violentmonkey (desktop Chrome and Firefox for
  Android). The iPhone Userscripts app uses a promise-based API and needs a shim; treat it as untested.
- Progress is **chapter-level**. No completion percentage is stored, and a lower chapter never moves
  the resume point backwards. The dwell time and minimum scroll are configurable in Settings.
- Asura's Terms restrict scraping and automation; the design is browser-side (what the browser
  already loads) rather than server-side crawling, and no new server requests go to Asura.

### Login (built)
- Single owner, email + password, Argon2id hash, 30-day server session, lockout after five failures.
- `client/proxy.ts` redirects signed-out visitors; FastAPI checks the session row on every private
  route. Sign-out ends the session immediately.

### Not built, and deliberately so
- New-chapter reminders and email notifications.
- Reading history statistics beyond the week, collections, recommendations.
- Any AI recommendations until tracking is reliable.

## Success for this milestone

> I can search for a manhwa, add it to my personal library, see its information, and manage my
> reading status.

Status: **met.** Verified in a real browser end to end (search → Track → library → chapter → status).
