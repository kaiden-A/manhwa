# Reading sync (userscript)

The web app is the switchboard. A userscript is the only thing that can see the page you are
reading, so it lives in the browser and sends one small note per chapter.

- **Supported today:** Asura Scans (`asuracomic.net`) on a desktop browser with Tampermonkey or
  Violentmonkey.
- **Not supported:** Chrome on Android (no extensions), Mihon/Webtoon app readers, and any site
  without an adapter. A browser script cannot see another app's screen.
- The server never crawls Asura. The script reads the page your browser already loaded.

## Install

1. In the app, open **Settings** and press **Connect a browser**. A six-character code appears and
   expires in ten minutes.
2. Install [Tampermonkey](https://www.tampermonkey.net/) (or Violentmonkey) in that browser.
3. Install the script:
   - from the settings page, click **Manhwa Shelf script**; or
   - open <http://localhost:3000/asura.user.js> and accept Tampermonkey's install screen.
4. Open any Asura chapter. A small paper panel appears in the corner the first time.
5. Type the server address (the default is `http://127.0.0.1:8000`) and paste the code, then press
   **Connect**.
6. Back in Settings, the browser appears under **Connected**. Open a chapter and read; the activity
   list should show the note.

The code is exchanged for a long device token stored in Tampermonkey's storage. The token is never
written into the downloaded script, so updating the script does not lose the pairing.

## What one chapter does

```
page load
  ├─ parse /comics/<slug>-<id>/chapter/<n>      → series key + chapter (URL-first)
  ├─ read <h1> / og:title                        → title
  ├─ fetch /api/userscript/config                → your settings, once
  ├─ wait 12 s visible + scroll 5%              → the "actually reading" guard
  └─ POST /api/reading                          → one note
```

There is no interval and no per-minute polling. If the page stays hidden, the dwell timer pauses.
If the network fails, the note waits in the outbox and retries with the same `event_id`, so the
server can tell a retry from a second chapter.

The note looks like this:

```json
{
  "event_id": "asura-m3f2k1-a8c2d9e1",
  "site": "asura",
  "series_key": "lookism-abc123",
  "title": "Lookism",
  "chapter": 636,
  "page_url": "https://asuracomic.net/comics/lookism-abc123/chapter/636"
}
```

No percentages, no scroll offsets, no page images, no browsing history.

## How a note becomes a shelf update

1. The device token is checked. Revoked or missing → `401`, nothing is written.
2. `event_id` already in `ingest_log` → `duplicate`, nothing is written.
3. If tracking or the site is disabled → `ignored`.
4. Match order: saved `(site, series_key)` → exact normalised title/alias → exact AniList match
   (only when auto-add is on) → otherwise the review inbox.
5. Furthest chapter wins. A lower chapter never moves the bookmark backwards.
6. The diary (`reading_events`) gets one row only when the bookmark moves.

## Settings reference

| Setting | Default | Effect |
|---|---|---|
| Track my reading | on | Master kill switch. Off means the script reads the config and does nothing. |
| Auto-add new series | off | Adds only an exact AniList title match; everything else waits in the inbox. |
| Wait before counting | 12 s | Visible time before a chapter can count. |
| Scroll before counting | 5% | How far the reader must move. `Any scroll` accepts a short chapter. |
| Sites | Asura on | Enables adapters the script already ships. A new site needs a script update. |

Changes apply on the next chapter you open. There is no push channel into Tampermonkey; the browser
asks the API for its orders.

## Troubleshooting

| Symptom | Check |
|---|---|
| No panel on first visit | Tampermonkey enabled, script enabled, URL is `asuracomic.net`, browser console for `[Manhwa Shelf]`. |
| "A device token is required" / `401` | Code expired, code already used, or the browser was revoked. Generate a new code in Settings. |
| Panel appears on every page | The browser has no token yet. Pair once; if it still appears, the script is running in a different browser profile. |
| Note never arrives | Settings → Activity. If empty, run **Manhwa Shelf — send test note** from the Tampermonkey menu. |
| Wrong title in the inbox | Add the title from Discover first; **Add via AniList** only accepts an exact title match. The slug mapping is remembered after the first match. |
| Works in Chrome, not Android Chrome | Chrome mobile has no userscript support. Use Firefox on Android (Tampermonkey) or Safari with a userscript app. |
| Test note says "Could not reach the shelf API" | The API is not running on the address in the setup panel, or a firewall blocks it. |

The Tampermonkey menu also has:

- **connect / repair** — reopen the setup panel.
- **send test note** — verifies the token and the API without touching the shelf.
- **forget this browser** — removes the local token. Revoke the device in Settings as well.

## Deploying

The default server address is `http://127.0.0.1:8000`, which is right for local development.

When the API is deployed:

1. Add the deployed origin to `@connect` in `client/public/asura.user.js` (for example
   `@connect manhwa-api.example.run.app`). Tampermonkey will also ask once when a new host is called.
2. Type the HTTPS API address into the setup panel on each browser.
3. Serve the script from the deployed web app at `/asura.user.js`.

Reading on a second device on your own network also needs the API to be reachable: `npm run dev` binds
uvicorn to `127.0.0.1`, so start it with `--host 0.0.0.0`, use the machine's LAN address in the setup
panel, and add that host to `@connect`.

Tampermonkey's update checking is intentionally not configured: this file is served by the app, and
a localhost `@updateURL` would fail whenever the app is closed. Reinstall or paste the new version
after a script change.

## iOS and other managers

The script uses the classic `GM_xmlhttpRequest` / `GM_getValue` / `GM_setValue` API, which
Tampermonkey and Violentmonkey support synchronously. The free **Userscripts** app on iOS exposes a
different (promise-based) API surface, so it may need a small compatibility shim before it can run
this file. Treat iPhone support as untested until that shim exists.

## Adding a site

The shared logic (dwell, outbox, pairing, settings) is site-agnostic. An adapter is:

1. a `@match` line for the domain;
2. a URL pattern that yields the series key and chapter;
3. a title source (`h1` or `og:title` usually works);
4. a `sites` key on the server (`automation_settings.sites`).

The scroll container is detected generically: the script uses the document scroller unless a larger
scrollable element exists. Verify the selectors in a real browser before shipping an adapter; a
chapter URL that changes shape is the one thing URL-first parsing cannot survive.
