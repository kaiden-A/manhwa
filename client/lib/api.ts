import type {
  AddResult,
  DiscoverItem,
  LibraryEntry,
  LibraryList,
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

/** The only fetch layer. Every API call goes through here, so errors read the same everywhere. */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
      cache: "no-store",
    });
  } catch {
    throw new ApiError("The API is not reachable. Is the FastAPI server running on port 8000?", 0);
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
};
