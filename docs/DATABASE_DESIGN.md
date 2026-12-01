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
| `email` | text, unique | Login identity. |
| `display_name` | text | Greeting and account label. |
| `password_hash` | text, nullable | Argon2id hash. Never a plain password. |
| `failed_attempts` | int | Lockout counter. |
| `locked_until` | timestamp, nullable | Lockout window. |
| `last_login_at` | timestamp, nullable | Audit. |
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
| `source` | text | `manual` or a site key (`asura`); `import` later. |
| `created_at` | timestamp | The reading timeline. |

**Why it is append-only:** statistics and the chapter log are derived from facts. A correction adds a
new event; it does not rewrite the past. If matching rules change later, the events can be replayed
into a rebuilt resume point.

### `sessions`
One row per signed-in device.

| Column | Type | Why |
|---|---|---|
| `id` | int, PK | Ordering. |
| `user_id` | FK → users | Whose session. |
| `token_hash` | text, unique | SHA-256 of the cookie token; the raw token is never stored. |
| `user_agent` | text, nullable | Which device, for the account screen later. |
| `created_at`, `expires_at`, `revoked_at` | timestamps | 30-day lifetime, instant revocation. |

**Why a session row and not a JWT:** deleting the row signs a device out immediately. A JWT stays
valid until it expires.

**Invariant today:** `last_chapter` changes through `PATCH /library/{id}/progress` or through a
matched reading note (`POST /api/reading`). Both write their `reading_events` row in the same
transaction, so the bookmark and the diary cannot disagree.

## Automation tables

The userscript never touches the database. It holds a bearer token and asks the API for settings.

### `automation_settings`
One row per owner; the web app is the only editor.

| Column | Type | Why |
|---|---|---|
| `tracking_enabled` | bool | The kill switch. The script reads it before doing anything. |
| `auto_add` | bool | Add only an exact AniList title match; everything else waits in the inbox. |
| `dwell_seconds` | int | How long a chapter must stay visible before it counts. |
| `min_scroll_percent` | int | How far the reader must move; guards against misclicks. |
| `sites` | JSON | Which adapters are enabled (`{"asura": true}`). |
| `config_version` | int | Bumped on every write; a cached copy can be recognized as stale. |

### `devices`
One row per browser running the script.

| Column | Type | Why |
|---|---|---|
| `name` | text | "Firefox · Windows", shown in Settings. |
| `token_hash` | text, unique | SHA-256 of the device token; the raw token is returned once. |
| `token_hint` | text | A short prefix for the UI; not enough to authenticate. |
| `last_seen_at` | timestamp | The only honest "installed" signal; a browser can be offline. |
| `revoked_at` | timestamp, nullable | Instant revocation without deleting history. |

### `pairing_codes`
Six characters, ten minutes, single use. The script exchanges a code for a device token, so no secret
is baked into the downloaded `.user.js` file.

### `series_keys`
`(site, series_key) → manhwa_id`. Written after the first successful match, so every later visit
skips title matching entirely.

### `pending_readings`
The review inbox. An unmatched note is stored with its site, slug, title and chapter; it is never
guessed into a shelf entry.

### `ingest_log`
Every note that reached the API: `accepted`, `added`, `pending`, `duplicate`, `ignored`, `test`.
`event_id` is unique, which is what makes retries safe.


## Relationships

```
users 1 ──< library_entries >── 1 manhwa
users 1 ──< reading_events  >── 1 manhwa
users 1 ──< devices
users 1 ──< pairing_codes
users 1 ──< pending_readings
users 1 ── 1 automation_settings
manhwa 1 ──< series_keys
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
- Login failures increment `failed_attempts`; five failures set `locked_until` for 15 minutes. A
  successful login resets both.
- Session tokens are random and stored as SHA-256 hashes; the cookie is `HttpOnly`, `SameSite=Lax`.

## Matching rules (as implemented)

1. Exact saved key: `(site, series_key)` in `series_keys`.
2. Exact normalised title against `title`, `title_romaji`, `title_native`, or an alias in
   `extra_metadata.aliases`.
3. Exact normalised AniList match, but only when auto-add is enabled.
4. Otherwise the note goes to `pending_readings`; the user resolves it in Settings.

Names are never enough to merge two titles, and spelling distance is never used to guess.

## Next schema steps

- **Alembic** replaces `create_all` and the startup column check before the next schema change.

