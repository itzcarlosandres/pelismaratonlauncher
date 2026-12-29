export interface Genre {
  id?: number;
  name: string;
  slug: string;
}

export interface LanguageItem {
  code: string;
  name: string;
  flag: string;
}

export interface MediaCard {
  id: number;
  type: "movie" | "series";
  slug: string;
  title: string;
  original_title?: string | null;
  year?: number | null;
  duration_minutes?: number | null;
  synopsis_short?: string;
  poster_url: string;
  backdrop_url: string;
  rating?: string | number | null;
  genres: Genre[];
  quality?: string | null;
  quality_color?: string | null;
  size?: string | null;
  is_hot?: boolean;
  languages: LanguageItem[];
}

export interface UpcomingReleaseItem {
  tmdb_id: number;
  type: "movie" | "series";
  title: string;
  year?: number | null;
  poster_url: string;
  rating?: string | number | null;
  release_date: string;
  release_label: string;
  available: boolean;
  url: string;
}

export interface TorrentItem {
  id: number;
  quality: string;
  quality_color?: string | null;
  codec?: string | null;
  file_size?: string | null;
  audio_languages: string[];
  subtitles: string[];
  seeders_count: number;
  is_verified: boolean;
  has_magnet: boolean;
  has_file: boolean;
}

export interface VideoItem {
  id: number;
  server_name: string;
  title?: string | null;
  language?: string | null;
  quality?: string | null;
  embed_url: string;
}

export interface CastMember {
  name: string;
  character?: string | null;
  photo_url?: string | null;
}

export interface MovieDetail extends MediaCard {
  synopsis?: string | null;
  editorial_content?: string | null;
  trailer_youtube_id?: string | null;
  imdb_rating?: string | number | null;
  rating_tmdb?: string | number | null;
  cast: CastMember[];
  torrents: TorrentItem[];
  videos: VideoItem[];
}

export interface EpisodeItem {
  id: number;
  episode_number: number;
  title: string;
  overview?: string | null;
  still_url?: string | null;
  torrents: TorrentItem[];
}

export interface SeasonItem {
  id: number;
  season_number: number;
  name: string;
  poster_url?: string | null;
  torrents: TorrentItem[];
  episodes: EpisodeItem[];
}

export interface SeriesDetail extends MediaCard {
  synopsis?: string | null;
  editorial_content?: string | null;
  trailer_youtube_id?: string | null;
  imdb_rating?: string | number | null;
  rating_tmdb?: string | number | null;
  number_of_seasons?: number | null;
  number_of_episodes?: number | null;
  seasons: SeasonItem[];
}

export interface HomePayload {
  hero: MediaCard[];
  recent_movies: MediaCard[];
  recent_series: MediaCard[];
  popular_movies: MediaCard[];
  qualities: string[];
  genres: Genre[];
  languages?: LanguageItem[];
  years?: number[];
  counts: {
    movies: number;
    series: number;
  };
  brand?: {
    name: string;
    brand_mode: string;
    brand_text: string;
    logo_url?: string | null;
    logo_alt: string;
    favicon_url?: string | null;
  };
  maintenance?: {
    enabled: boolean;
    title: string;
    message: string;
    eta?: string;
  };
}

export interface QuotaStatus {
  mode: "unlimited" | "free_user" | "guest";
  allowed: boolean;
  used: number;
  limit: number | null;
  remaining: number | null;
  requires_login: boolean;
  requires_membership: boolean;
}

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  avatar_url?: string | null;
  is_admin: boolean;
  membership: {
    tier: string;
    label: string;
    color: string;
  };
  membership_expires_at?: string | null;
  quota: QuotaStatus;
  device_slots?: {
    used: number;
    limit: number;
  };
}

export interface DeviceCodeResponse {
  device_code: string;
  user_code: string;
  verification_url: string;
  expires_in: number;
  interval: number;
}

export interface LauncherDeviceItem {
  id: number;
  device_name: string;
  platform: string;
  app_version?: string | null;
  last_used_at?: string | null;
  is_current?: boolean;
}

export interface DevicePollResponse {
  status: "pending" | "approved" | "declined" | "expired";
  message?: string;
  token?: string;
  user?: UserProfile;
  device?: LauncherDeviceItem | null;
}

export interface DevicesPayload {
  slots_used: number;
  slots_limit: number;
  devices: LauncherDeviceItem[];
}

export interface LocalDownloadEntry {
  id: string;
  torrentId: number;
  title: string;
  quality: string;
  size?: string | null;
  posterUrl: string;
  magnetLink?: string | null;
  torrentFileUrl?: string | null;
  localPath?: string | null;
  startedAt: string;
}

export interface ContentRequestItem {
  id: number;
  title: string;
  type: "movie" | "series";
  year?: number | null;
  tmdb_id?: number | null;
  poster_path?: string | null;
  note?: string | null;
  status: string;
  available_slug?: string | null;
  created_at: string;
}

export interface RequestSearchResult {
  tmdb_id: number;
  type: "movie" | "series";
  title: string;
  year?: string | null;
  poster_path?: string | null;
  poster_url?: string | null;
  available_slug?: string | null;
  already_requested?: boolean;
  request_status?: string | null;
}

export interface ReleaseNotificationItem extends MediaCard {
  updated_at?: string | null;
  read?: boolean;
}

export interface LauncherVersionInfo {
  version: string;
  download_url: string;
  notes?: string | null;
}

export interface ActiveTorrentTransfer {
  id: number;
  name: string;
  progress_pct: number;
  downloaded_bytes: number;
  total_bytes: number;
  download_speed_bps: number;
  upload_speed_bps: number;
  peers: number;
  state: "downloading" | "paused" | "completed" | "error" | string;
  error?: string | null;
  output_path: string;
  poster_url?: string | null;
}
