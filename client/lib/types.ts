export type ReadingStatus =
  | "reading"
  | "completed"
  | "on_hold"
  | "dropped"
  | "plan_to_read"
  | "rereading";

export type PublicationStatus =
  | "ongoing"
  | "completed"
  | "hiatus"
  | "cancelled"
  | "not_yet_published"
  | "unknown";

export interface Manhwa {
  id: number;
  provider: string;
  external_id: string;
  title: string;
  title_romaji: string | null;
  title_native: string | null;
  cover_url: string | null;
  description: string | null;
  genres: string[];
  publication_status: PublicationStatus;
  total_chapters: number | null;
  average_score: number | null;
}

export interface LibraryEntry {
  id: number;
  manhwa: Manhwa;
  status: ReadingStatus;
  last_chapter: number;
  completed_chapters: number;
  last_read_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LibraryList {
  items: LibraryEntry[];
  total: number;
  counts: Record<ReadingStatus, number>;
}

export interface DiscoverItem {
  provider: string;
  external_id: string;
  title: string;
  title_romaji: string | null;
  title_native: string | null;
  cover_url: string | null;
  description: string | null;
  genres: string[];
  publication_status: PublicationStatus;
  total_chapters: number | null;
  average_score: number | null;
  country_of_origin?: string | null;
}

export interface SearchResult {
  items: DiscoverItem[];
  has_next: boolean;
  page: number;
}

export interface AddResult {
  created: boolean;
  entry: LibraryEntry;
}

export interface ReadingEvent {
  id: number;
  chapter: number;
  source: string;
  created_at: string;
  manhwa: Manhwa;
}

export interface DailyActivity {
  date: string;
  chapter_count: number;
}

export interface Stats {
  counts: Record<ReadingStatus, number>;
  total_titles: number;
  chapters_completed: number;
  chapters_this_week: number;
  current_streak_days: number;
  weekly_activity: DailyActivity[];
}

export type SortKey = "last_read" | "recently_added" | "title" | "progress";

export interface AutomationSettings {
  tracking_enabled: boolean;
  auto_add: boolean;
  dwell_seconds: number;
  min_scroll_percent: number;
  sites: Record<string, boolean>;
  config_version: number;
  updated_at: string;
}

export interface Device {
  id: number;
  name: string;
  token_hint: string;
  last_seen_at: string | null;
  created_at: string;
  revoked_at: string | null;
}

export interface PairingCode {
  code: string;
  expires_at: string;
}

export interface InboxItem {
  id: number;
  site: string;
  series_key: string;
  title: string;
  chapter: number;
  created_at: string;
}

export interface IngestLog {
  id: number;
  device_id: number | null;
  event_id: string;
  status: string;
  detail: string | null;
  site: string;
  chapter: number | null;
  received_at: string;
}
