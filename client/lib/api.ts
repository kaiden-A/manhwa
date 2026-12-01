import type {
  AddResult,
  AutomationSettings,
  Device,
  DiscoverItem,
  InboxItem,
  IngestLog,
  LibraryEntry,
  LibraryList,
  PairingCode,
  ReadingEvent,
  ReadingStatus,
  SearchResult,
  SortKey,
  Stats,
} from "@/lib/types";

const BASE = "/backend";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type RequestOptions = { redirectOn401?: boolean };

/** A stale cookie is still a cookie: the proxy would bounce /login back to /. Clear it before redirecting. */
async function clearSessionAndRedirect(): Promise<void> {
  if (typeof window === "undefined") return;
  const next = window.location.pathname + window.location.search;
  try {
    await fetch(`${BASE}/auth/logout`, { method: "POST", credentials: "include" });
  } catch {
    /* the redirect still has to happen */
  }
  window.location.href = `/login?next=${encodeURIComponent(next)}`;
}

/** The only fetch layer. Every API call goes through here, so errors read the same everywhere. */
async function request<T>(path: string, init?: RequestInit, options: RequestOptions = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new ApiError("The API is not reachable. Is the FastAPI server running on port 8000?", 0);
  }
  if (response.status === 401 && options.redirectOn401 !== false && typeof window !== "undefined") {
    if (!window.location.pathname.startsWith("/login")) {
      void clearSessionAndRedirect();
    }
  }
  if (!response.ok) {
    let detail = `Request failed (${response.status}).`;
    try {
      const body = await response.json();
      if (typeof body.detail === "string") detail = body.detail;
      else if (Array.isArray(body.detail)) detail = body.detail[0]?.msg ?? detail;
    } catch {
      /* keep the generic message */
    }
    throw new ApiError(detail, response.status);
  }
  return (await response.json()) as T;
}

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export const api = {
  login(email: string, password: string) {
    return request<User>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }, { redirectOn401: false });
  },

  me() {
    return request<User>("/auth/me", undefined, { redirectOn401: false });
  },

  logout() {
    return request<{ ok: boolean }>("/auth/logout", { method: "POST" }, { redirectOn401: false });
  },

  logoutAll() {
    return request<{ ok: boolean }>("/auth/logout-all", { method: "POST" });
  },

  search(q: string, page = 1) {
    return request<SearchResult>(`/discover/search${query({ q, page })}`);
  },

  add(item: DiscoverItem) {
    const metadata = { ...item };
    delete (metadata as Partial<DiscoverItem>).country_of_origin;
    return request<AddResult>("/discover/add", {
      method: "POST",
      body: JSON.stringify({ external_id: item.external_id, provider: "anilist", metadata }),
    });
  },

  library(params: { q?: string; status?: ReadingStatus | "all"; sort?: SortKey } = {}) {
    return request<LibraryList>(
      `/library${query({
        q: params.q,
        status: params.status === "all" ? undefined : params.status,
        sort: params.sort,
      })}`,
    );
  },

  entry(id: number) {
    return request<LibraryEntry>(`/library/${id}`);
  },

  patchEntry(id: number, body: Partial<{ status: ReadingStatus; notes: string }>) {
    return request<LibraryEntry>(`/library/${id}`, { method: "PATCH", body: JSON.stringify(body) });
  },

  setProgress(id: number, chapter: number) {
    return request<LibraryEntry>(`/library/${id}/progress`, {
      method: "PATCH",
      body: JSON.stringify({ last_chapter: chapter, source: "manual" }),
    });
  },

  history(limit = 20) {
    return request<ReadingEvent[]>(`/library/history${query({ limit })}`);
  },

  stats() {
    return request<Stats>("/stats");
  },

  settings() {
    return request<AutomationSettings>("/settings");
  },

  patchSettings(
    body: Partial<
      Pick<
        AutomationSettings,
        "tracking_enabled" | "auto_add" | "dwell_seconds" | "min_scroll_percent" | "sites"
      >
    >,
  ) {
    return request<AutomationSettings>("/settings", { method: "PATCH", body: JSON.stringify(body) });
  },

  devices() {
    return request<Device[]>("/devices");
  },

  pairingCode() {
    return request<PairingCode>("/devices/pairing-code", { method: "POST" });
  },

  revokeDevice(id: number) {
    return request<{ ok: boolean }>(`/devices/${id}`, { method: "DELETE" });
  },

  inbox() {
    return request<InboxItem[]>("/inbox");
  },

  addInbox(id: number) {
    return request<LibraryEntry>(`/inbox/${id}/add`, { method: "POST", body: "{}" });
  },

  dismissInbox(id: number) {
    return request<{ ok: boolean }>(`/inbox/${id}`, { method: "DELETE" });
  },

  activity(limit = 8) {
    return request<IngestLog[]>(`/automation/activity${query({ limit })}`);
  },
};

export interface User {
  id: number;
  email: string;
  display_name: string;
  last_login_at: string | null;
}
