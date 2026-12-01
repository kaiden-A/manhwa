// ==UserScript==
// @name         Manhwa Shelf — Reading Sync
// @namespace    manhwa-shelf.local
// @version      1.0.0
// @description  Sends the Asura chapter you are reading to your own Manhwa Shelf.
// @author       Manhwa Shelf
// @match        https://asuracomic.net/*
// @match        https://*.asuracomic.net/*
// @noframes
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @connect      127.0.0.1
// @connect      localhost
// ==/UserScript==

/*
 * How it works, in one breath:
 *   parse the chapter URL → wait until you have actually read → send one small note.
 *
 * There is no polling and no background service. The only network calls are a config read
 * when a chapter opens, and one note when the dwell + scroll guards are satisfied.
 *
 * The web app owns the settings. This file only owns the address, the device token, and the
 * selectors for the sites it knows how to read.
 */

(function () {
  "use strict";

  const VERSION = "1.0.0";
  const SITE = "asura";
  const DEFAULT_API = "http://127.0.0.1:8000";
  const KEYS = {
    api: "msh.v1.api",
    token: "msh.v1.token",
    config: "msh.v1.config",
    outbox: "msh.v1.outbox",
  };
  const DEFAULT_CONFIG = {
    version: 0,
    tracking_enabled: true,
    auto_add: false,
    dwell_seconds: 12,
    min_scroll_percent: 5,
    sites: { asura: true },
  };

  let config = cachedConfig() || DEFAULT_CONFIG;
  let stopWatching = null;
  let lastUrl = location.href;
  let menuRegistered = false;

  // ───────────────────────────── storage ─────────────────────────────

  function read(key, fallback) {
    try {
      const value = GM_getValue(key, null);
      return value === null || value === undefined ? fallback : value;
    } catch (error) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      GM_setValue(key, value);
    } catch (error) {
      /* storage can be unavailable; the page still works */
    }
  }

  function apiBase() {
    return String(read(KEYS.api, DEFAULT_API)).replace(/\/+$/, "");
  }

  function token() {
    return String(read(KEYS.token, ""));
  }

  function cachedConfig() {
    const value = read(KEYS.config, null);
    return value && typeof value === "object" ? value : null;
  }

  // ───────────────────────────── transport ─────────────────────────────

  function request(base, method, path, body) {
    return new Promise(function (resolve, reject) {
      const headers = {};
      if (body !== undefined) headers["Content-Type"] = "application/json";
      if (token()) headers.Authorization = "Bearer " + token();

      GM_xmlhttpRequest({
        method: method,
        url: base.replace(/\/+$/, "") + path,
        headers: headers,
        data: body === undefined ? undefined : JSON.stringify(body),
        timeout: 20000,
        onload: function (response) {
          let data = null;
          try {
            data = JSON.parse(response.responseText);
          } catch (error) {
            data = null;
          }
          if (response.status >= 200 && response.status < 300) {
            resolve(data);
            return;
          }
          let detail = data && data.detail;
          if (Array.isArray(detail)) detail = detail[0] && detail[0].msg;
          const failure = new Error(detail || "HTTP " + response.status);
          failure.status = response.status;
          reject(failure);
        },
        onerror: function () {
          reject(new Error("Could not reach the shelf API."));
        },
        ontimeout: function () {
          reject(new Error("The shelf API timed out."));
        },
      });
    });
  }

  function api(method, path, body) {
    return request(apiBase(), method, path, body);
  }

  async function refreshConfig() {
    const next = await api("GET", "/userscript/config");
    if (next && typeof next === "object") {
      config = next;
      write(KEYS.config, next);
    }
    return config;
  }

  // ───────────────────────────── the outbox ─────────────────────────────

  let flushing = false;

  function outbox() {
    const value = read(KEYS.outbox, []);
    return Array.isArray(value) ? value : [];
  }

  function saveOutbox(items) {
    write(KEYS.outbox, items.slice(-40));
  }

  function enqueue(payload) {
    const items = outbox();
    if (items.some((item) => item.payload && item.payload.event_id === payload.event_id)) return;
    items.push({ payload: payload, attempts: 0, next_at: 0 });
    saveOutbox(items);
  }

  async function flushOutbox() {
    if (flushing || !token()) return;
    flushing = true;
    try {
      let items = outbox();
      for (const item of items.slice()) {
        if (!item || !item.payload) continue;
        if (item.next_at && item.next_at > Date.now()) continue;
        try {
          const result = await api("POST", "/reading", item.payload);
          items = items.filter((row) => row.payload.event_id !== item.payload.event_id);
          saveOutbox(items);
          report(result);
        } catch (error) {
          if (error.status === 401) {
            toast("Pairing expired — reconnect from the script menu.", "bad");
            break;
          }
          if (
            error.status &&
            error.status >= 400 &&
            error.status < 500 &&
            error.status !== 408 &&
            error.status !== 429
          ) {
            // The server will never accept this note; keeping it would retry forever.
            items = items.filter((row) => row.payload.event_id !== item.payload.event_id);
            saveOutbox(items);
            continue;
          }
          item.attempts = (item.attempts || 0) + 1;
          item.next_at = Date.now() + Math.min(120000, 5000 * Math.pow(2, item.attempts));
          saveOutbox(items);
          break;
        }
      }
    } finally {
      flushing = false;
    }
  }

  function report(result) {
    if (!result) return;
    if (result.status === "accepted" || result.status === "added") {
      toast(
        (result.title || "Chapter") +
          " · chapter " +
          (result.chapter == null ? result.last_chapter : result.chapter) +
          " saved",
        "ok"
      );
    } else if (result.status === "pending") {
      toast("New series sent to the review inbox.", "warn");
    } else if (result.status === "ignored") {
      toast(result.message || "Tracking is paused.", "warn");
    }
    // duplicate: silent. It is almost always a retry of a note that already landed.
  }

  // ───────────────────────────── page parsing ─────────────────────────────

  function parseChapter() {
    const patterns = [
      /\/comics\/([^/?#]+)\/chapter\/(\d+(?:\.\d+)?)/i,
      /\/series\/([^/?#]+)\/chapter\/(\d+(?:\.\d+)?)/i,
    ];
    for (const pattern of patterns) {
      const match = location.pathname.match(pattern);
      if (match) {
        const chapter = Math.floor(Number(match[2]));
        if (!Number.isFinite(chapter) || chapter <= 0) return null;
        return {
          seriesKey: decodeURIComponent(match[1]).slice(0, 200),
          chapter: chapter,
          title: readTitle(match[1]),
        };
      }
    }
    return null;
  }

  function readTitle(slug) {
    const candidates = [];
    const heading = document.querySelector("h1");
    if (heading && heading.textContent) candidates.push(heading.textContent);
    const og = document.querySelector('meta[property="og:title"]');
    if (og && og.getAttribute("content")) candidates.push(og.getAttribute("content"));
    if (document.title) candidates.push(document.title);

    for (const raw of candidates) {
      const cleaned = cleanTitle(raw);
      if (cleaned && !/^asura/i.test(cleaned) && !/^read\b/i.test(cleaned)) return cleaned;
    }
    return titleFromSlug(slug);
  }

  function cleanTitle(raw) {
    let text = String(raw || "").replace(/\s+/g, " ").trim();
    text = text.replace(/\s*[-|–—:]\s*(chapter|ch\.?|episode|ep\.?)\s*[\d.]+.*$/i, "");
    text = text.replace(/\s*[-|–—]\s*(read|online)\b.*$/i, "");
    text = text.replace(/\s*[|–—]\s*asura(\s*scans?)?\s*$/i, "");
    text = text.replace(/\s*[-|–—]\s*asura(\s*scans?)?\b.*$/i, "");
    return text.trim().slice(0, 300);
  }

  function titleFromSlug(slug) {
    return String(slug || "")
      .replace(/-\d+$/, "")
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, function (character) {
        return character.toUpperCase();
      })
      .trim()
      .slice(0, 300);
  }

  function findScroller() {
    const documentScroller = document.scrollingElement || document.documentElement;
    // Most long-strip readers scroll the document. Only scan for an inner container when the
    // document itself cannot scroll; scanning every div on a long page would force layout work.
    if (documentScroller.scrollHeight > window.innerHeight + 120) return documentScroller;

    let best = documentScroller;
    let bestScore = documentScroller.scrollHeight - window.innerHeight;
    const candidates = document.querySelectorAll("main, section, div");
    for (const element of candidates) {
      if (element.scrollHeight <= element.clientHeight + 120) continue;
      const overflow = getComputedStyle(element).overflowY;
      if (overflow !== "auto" && overflow !== "scroll" && overflow !== "overlay") continue;
      const score = element.scrollHeight - element.clientHeight;
      if (score > bestScore) {
        best = element;
        bestScore = score;
      }
    }
    return best;
  }

  function scrollRatio(element) {
    const max = element.scrollHeight - element.clientHeight;
    if (max <= 40) return 1; // a one-screen chapter cannot be scrolled; reading it is enough
    const top = element === document.scrollingElement ? window.scrollY : element.scrollTop;
    return Math.min(1, Math.max(0, top / max));
  }

  // ───────────────────────────── watching one chapter ─────────────────────────────

  function watchChapter() {
    const parsed = parseChapter();
    if (!parsed) return;

    if (stopWatching) stopWatching();
    const element = findScroller();
    const dwellMs = Math.max(3, Number(config.dwell_seconds) || 12) * 1000;
    const minRatio = Math.max(0, Number(config.min_scroll_percent) || 0) / 100;

    let visibleSince = document.visibilityState === "visible" ? Date.now() : null;
    let accumulated = 0;
    let maxRatio = scrollRatio(element);
    let sent = false;
    let timer = null;
    let stopped = false;

    function visibleMs() {
      return accumulated + (visibleSince === null ? 0 : Date.now() - visibleSince);
    }

    function schedule(delay) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(trySend, Math.max(250, delay));
    }

    function trySend() {
      if (stopped || sent) return;
      if (document.visibilityState !== "visible") return; // visibility listener will resume
      const elapsed = visibleMs();
      if (elapsed < dwellMs) {
        schedule(dwellMs - elapsed + 150);
        return;
      }
      if (maxRatio < minRatio) return; // the scroll listener resumes when the threshold is crossed
      send();
    }

    function send() {
      if (sent) return;
      sent = true;
      enqueue({
        event_id:
          SITE + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10),
        site: SITE,
        series_key: parsed.seriesKey,
        title: parsed.title,
        chapter: parsed.chapter,
        page_url: location.href.slice(0, 500),
      });
      void flushOutbox();
    }

    function onScroll() {
      if (stopped) return;
      maxRatio = Math.max(maxRatio, scrollRatio(element));
      if (!sent && maxRatio >= minRatio) trySend();
    }

    function onVisibility() {
      if (stopped) return;
      if (document.visibilityState === "visible") {
        visibleSince = Date.now();
        schedule(250);
      } else if (visibleSince !== null) {
        accumulated += Date.now() - visibleSince;
        visibleSince = null;
        if (!sent) void flushOutbox();
      }
    }

    function onPageHide() {
      if (!sent) void flushOutbox();
    }

    element.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("online", flushOutbox);

    schedule(dwellMs);
    void flushOutbox();

    stopWatching = function () {
      stopped = true;
      if (timer) clearTimeout(timer);
      element.removeEventListener("scroll", onScroll);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("online", flushOutbox);
    };
  }

  // ───────────────────────────── routing ─────────────────────────────

  async function route() {
    if (stopWatching) {
      stopWatching();
      stopWatching = null;
    }
    if (!token()) {
      showSetup();
      return;
    }
    try {
      await refreshConfig();
    } catch (error) {
      if (error.status === 401) {
        toast("Pairing expired — reconnect from the script menu.", "bad");
        return;
      }
      // Server down: cached settings still work, and notes keep waiting in the outbox.
    }
    if (!config.tracking_enabled) return;
    if (config.sites && config.sites[SITE] === false) return;
    watchChapter();
  }

  function watchUrlChanges() {
    const check = function () {
      if (location.href === lastUrl) return;
      lastUrl = location.href;
      setTimeout(function () {
        void route();
      }, 120);
    };

    for (const name of ["pushState", "replaceState"]) {
      const original = history[name];
      if (typeof original !== "function") continue;
      history[name] = function () {
        const result = original.apply(this, arguments);
        check();
        return result;
      };
    }
    window.addEventListener("popstate", check);
    const title = document.querySelector("title");
    if (title && window.MutationObserver) {
      new MutationObserver(check).observe(title, { childList: true, characterData: true, subtree: true });
    }
  }

  // ───────────────────────────── setup panel ─────────────────────────────

  let setupHost = null;

  function showSetup() {
    if (setupHost && document.documentElement.contains(setupHost)) {
      setupHost.remove();
    }
    setupHost = document.createElement("div");
    setupHost.style.cssText =
      "position:fixed;z-index:2147483647;right:16px;bottom:16px;left:auto;top:auto;max-width:calc(100vw - 24px);";
    const root = setupHost.attachShadow({ mode: "open" });
    root.innerHTML = [
      "<style>",
      ":host{all:initial}",
      "*{box-sizing:border-box}",
      ".card{width:340px;max-width:calc(100vw - 24px);background:#f2ead8;color:#141017;border:2px solid #0b0a12;",
      "box-shadow:6px 6px 0 rgba(0,0,0,.55);padding:16px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px}",
      ".head{display:flex;align-items:center;gap:10px;border-bottom:2px solid rgba(20,16,23,.2);padding-bottom:10px}",
      ".mark{display:grid;place-items:center;width:32px;height:32px;background:#ff4b2b;border:2px solid #0b0a12;font-size:15px;font-weight:700}",
      ".title{flex:1;min-width:0}.title b{display:block;font-size:12px;letter-spacing:.08em;text-transform:uppercase}",
      ".title small{display:block;margin-top:2px;font-size:9px;letter-spacing:.14em;text-transform:uppercase;opacity:.55}",
      ".x{border:0;background:transparent;font-size:20px;line-height:1;cursor:pointer;color:#141017;opacity:.5;padding:4px}",
      ".x:hover{opacity:1}",
      "label{display:block;margin-top:12px;font-size:9px;letter-spacing:.14em;text-transform:uppercase;font-weight:600;opacity:.6}",
      "input{display:block;width:100%;margin-top:5px;height:40px;border:2px solid #141017;background:#e5d9c1;color:#141017;",
      "padding:0 9px;font-family:inherit;font-size:12px;outline:none}",
      "input:focus{border-color:#ff4b2b}",
      ".hint{margin:10px 0 0;font-size:10.5px;line-height:1.5;opacity:.6}",
      ".error{margin:10px 0 0;padding:7px 8px;border:1.5px solid #d93a1e;color:#d93a1e;font-size:11px;line-height:1.4}",
      ".go{margin-top:12px;width:100%;min-height:42px;border:2px solid #0b0a12;background:#ff4b2b;color:#0b0a12;",
      "font-family:inherit;font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;cursor:pointer;box-shadow:3px 3px 0 #0b0a12}",
      ".go:disabled{opacity:.6;cursor:default}",
      ".fine{margin:10px 0 0;font-size:9px;line-height:1.5;opacity:.45}",
      "</style>",
      '<form class="card" role="dialog" aria-label="Connect Manhwa Shelf">',
      '<div class="head"><span class="mark">漫</span><div class="title"><b>Manhwa Shelf</b><small>connect this browser</small></div>',
      '<button class="x" type="button" aria-label="Close">×</button></div>',
      '<label>Server address<input class="server" type="url" spellcheck="false"></label>',
      '<label>Setup code<input class="code" type="text" inputmode="text" autocomplete="one-time-code" placeholder="ABC-123" maxlength="9"></label>',
      '<p class="hint">Open Settings → Connect a browser to get a one-time code.</p>',
      '<p class="error" hidden></p>',
      '<button class="go" type="submit">Connect →</button>',
      '<p class="fine">This exchanges the code for a device token stored in Tampermonkey. Revoke it any time from Settings.</p>',
      "</form>",
    ].join("");

    const form = root.querySelector("form");
    const serverInput = root.querySelector(".server");
    const codeInput = root.querySelector(".code");
    const errorBox = root.querySelector(".error");
    const button = root.querySelector(".go");

    serverInput.value = apiBase();
    codeInput.addEventListener("input", function () {
      codeInput.value = codeInput.value.toUpperCase();
    });
    root.querySelector(".x").addEventListener("click", function () {
      setupHost.remove();
    });

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      errorBox.hidden = true;
      button.disabled = true;
      button.textContent = "Connecting…";
      const server = serverInput.value.trim().replace(/\/+$/, "") || DEFAULT_API;
      try {
        const result = await request(server, "POST", "/devices/pair", {
          code: codeInput.value.trim(),
          name: browserName(),
        });
        if (!result || !result.token) throw new Error("The server did not return a token.");
        write(KEYS.api, server);
        write(KEYS.token, result.token);
        setupHost.remove();
        setupHost = null;
        toast("Connected · " + result.device.name, "ok");
        void route();
      } catch (error) {
        errorBox.textContent = error.message || "Could not connect.";
        errorBox.hidden = false;
        button.disabled = false;
        button.textContent = "Connect →";
      }
    });

    document.documentElement.appendChild(setupHost);
    setTimeout(function () {
      codeInput.focus();
    }, 50);
  }

  function browserName() {
    const agent = navigator.userAgent;
    const browser = /Firefox\//.test(agent)
      ? "Firefox"
      : /Edg\//.test(agent)
        ? "Edge"
        : /Chrome\//.test(agent)
          ? "Chrome"
          : "Browser";
    const platform = /Windows/.test(agent)
      ? "Windows"
      : /Mac/.test(agent)
        ? "macOS"
        : /Android/.test(agent)
          ? "Android"
          : /iPhone|iPad/.test(agent)
            ? "iOS"
            : "Browser";
    return (browser + " · " + platform).slice(0, 80);
  }

  // ───────────────────────────── toast ─────────────────────────────

  let toastHost = null;
  let toastTimer = null;

  function toast(message, tone) {
    if (toastHost) toastHost.remove();
    if (toastTimer) clearTimeout(toastTimer);
    toastHost = document.createElement("div");
    toastHost.style.cssText = "position:fixed;z-index:2147483647;left:16px;bottom:16px;";
    const root = toastHost.attachShadow({ mode: "open" });
    const color = tone === "bad" ? "#ff4b2b" : tone === "warn" ? "#f5b544" : "#ff4b2b";
    root.innerHTML = [
      "<style>:host{all:initial}",
      ".pill{display:flex;align-items:center;gap:8px;max-width:min(360px,calc(100vw - 32px));",
      "background:#0b0a12;color:#f2ead8;border:1.5px solid " + color + ";padding:9px 12px;",
      "font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10.5px;line-height:1.4;",
      "box-shadow:4px 4px 0 rgba(0,0,0,.45)}",
      ".dot{width:6px;height:6px;flex:0 0 auto;background:" + color + "}",
      "</style>",
      '<div class="pill"><span class="dot"></span><span>' + escapeHtml(message) + "</span></div>",
    ].join("");
    document.documentElement.appendChild(toastHost);
    toastTimer = setTimeout(function () {
      if (toastHost) toastHost.remove();
      toastHost = null;
    }, 4000);
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
    });
  }

  // ───────────────────────────── menu ─────────────────────────────

  function registerMenu() {
    if (menuRegistered) return;
    menuRegistered = true;
    if (typeof GM_registerMenuCommand !== "function") return;
    GM_registerMenuCommand("Manhwa Shelf — connect / repair", function () {
      showSetup();
    });
    GM_registerMenuCommand("Manhwa Shelf — send test note", async function () {
      if (!token()) {
        showSetup();
        return;
      }
      try {
        const result = await api("POST", "/devices/test");
        toast("Test note arrived · " + (result && result.device), "ok");
      } catch (error) {
        toast(error.message || "Test note failed.", "bad");
      }
    });
    GM_registerMenuCommand("Manhwa Shelf — forget this browser", function () {
      write(KEYS.token, "");
      write(KEYS.config, null);
      toast("Token removed. Reconnect from Settings.", "warn");
    });
  }

  // ───────────────────────────── boot ─────────────────────────────

  async function boot() {
    registerMenu();
    watchUrlChanges();
    console.info("[Manhwa Shelf] userscript " + VERSION + " on " + location.href);
    await route();
  }

  void boot();
})();
