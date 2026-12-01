# Database design

The database answers four questions: what a title is, where it comes from, what **I** have done with
it, and what happened when. Each answer lives in its own table so it can change without rewriting the
others.

## Tables

### `users`
One row today (the local owner). Exists now so every personal table has an owner from day one and a
real login can be added without a migration of meaning.

| Column | Type | Why |
|---|---|---|
| `id` | int, PK | Stable reference. |
| `email` | text, unique | Identity for the future login. |
| `display_name` | text | Greeting and account label. |
| `created_at` | timestamp | Audit. |

### `manhwa`
The canonical title and its metadata, copied from a provider.

| Column | Type | Why |
|---|---|---|
| `id` | int, PK | Used by every other table. |
| `provider` | text | Which provider this record came from (`anilist`). |
| `external_id` | text | The provider's own id. This is the identity that survives renames. |
| `title` | text | English title, used for display and search. |
| `title_romaji`, `title_native` | text | Alternative titles, used to match instead of guessing. |
| `cover_url` | text | Artwork. |
| `description` | text | Synopsis. |
| `genres` | JSON | Small list; a join table would be premature. |
| `publication_status` | enum | ongoing / completed / hiatus / cancelled / upcoming / unknown. |
| `total_chapters` | int, nullable | Null means "unknown", which is different from zero. |
| `average_score` | int, nullable | Provider score, out of 100 internally. |
| `extra_metadata` (column `metadata`) | JSON | Provider extras that do not deserve a column yet. |
| `created_at` | timestamp | Audit. |

**Duplicate prevention:** `UNIQUE (provider, external_id)`. The same AniList title can never be stored
twice. Title similarity is never part of identity.

### `library_entries`
My relationship with one title — the current state, not the history.

| Column | Type | Why |
|---|---|---|
| `id` | int, PK | Used by URLs (`/title/{id}`) and by the UI. |
| `user_id` | FK → users | Personal shelves. |
| `manhwa_id` | FK → manhwa | Which title. |
| `status` | enum | reading / completed / on_hold / dropped / plan_to_read / rereading. |
| `last_chapter` | int | **Where I stopped.** Not the same as the latest release. |
| `completed_chapters` | int | How many chapters are finished, for stats. |
| `last_read_at` | timestamp, nullable | Resume ordering and "8 hr ago". |
| `notes` | text | Personal note; unused in the UI yet. |
| `created_at`, `updated_at` | timestamp | Audit. |

**Duplicate prevention:** `UNIQUE (user_id, manhwa_id)`. Adding a title twice returns the existing row
and reports `created: false`; it is not an error.

**Why current progress is separate from history:** a resume point is one number that changes. Keeping
it on this row means the dashboard is one query. The events that produced it are stored separately.

### `reading_events`
Append-only. One row per chapter change.

| Column | Type | Why |
|---|---|---|
| `id` | int, PK | Ordering tiebreak. |
| `user_id` | FK → users | Whose history. |
| `manhwa_id` | FK → manhwa | Which title. |
| `chapter` | int | The chapter that was reached. |
| `source` | text | `manual` today; `userscript` and `import` later. |
| `created_at` | timestamp | The reading timeline. |

**Why it is append-only:** statistics and the chapter log are derived from facts. A correction adds a
new event; it does not rewrite the past. If matching rules change later, the events can be replayed
into a rebuilt resume point.

**Invariant today:** `last_chapter` changes only through `PATCH /library/{id}/progress`, which also
writes an event in the same transaction, so the two cannot disagree.

## Relationships

```
users 1 ──< library_entries >── 1 manhwa
users 1 ──< reading_events  >── 1 manhwa
```

A title exists independently of being shelved. Library state and history both point at the same
canonical title, never at each other.

## Rules enforced in code

- `last_chapter` is clamped to `0 … total_chapters` when the total is known.
- A chapter change sets `last_read_at`, moves `plan_to_read` to `reading`, and raises
  `completed_chapters` to at least `chapter - 1`.
- Marking a title completed sets `completed_chapters` to the known total (or the last chapter).
- Adding a title is idempotent per `(user, manhwa)`.
- Extra provider fields are filtered to real columns before insert, so a provider change cannot break
  the write.

## Matching rules (next phase, agreed order)

1. Exact provider identifier (`provider` + `external_id`).
2. Exact normalised title.
3. Known alternative title.
4. Similar spelling.
5. Ask the user when ambiguous.

Names are never enough to merge two titles.

## Next schema steps

- **Alembic** replaces `create_all` before any further schema change.
- `series_links`: provider key → `manhwa.id`, so Asura and other sites map onto one canonical title.
- `devices`: hashed device tokens for the userscript, separate from future login sessions.
- `ingest_log`: every incoming event with status (accepted / duplicate / unmatched / rejected), for
  the automation monitor.
- `sessions`: server-side login sessions once the login work starts.
