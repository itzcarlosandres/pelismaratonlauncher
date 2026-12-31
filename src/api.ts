import type {
  ContentRequestItem,
  DeviceCodeResponse,
  DevicePollResponse,
  DevicesPayload,
  HomePayload,
  LauncherVersionInfo,
  MediaCard,
  MovieDetail,
  QuotaStatus,
  ReleaseNotificationItem,
  RequestSearchResult,
  SeriesDetail,
  UpcomingReleaseItem,
  UserProfile,
} from "./types";

const BASE_URL_KEY = "pm_launcher_base_url";
const TOKEN_KEY = "pm_launcher_token";
const INSTALL_ID_KEY = "pm_launcher_install_id";

export function getInstallId(): string {
  let id = localStorage.getItem(INSTALL_ID_KEY);
  if (!id) {
    id = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `pm-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(INSTALL_ID_KEY, id);
  }
  return id;
}

export function getBaseUrl(): string {
  return localStorage.getItem(BASE_URL_KEY) || "https://pelismaraton.cv";
}

export function setBaseUrl(url: string): void {
  const normalized = url.trim().replace(/\/+$/, "");
  const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(normalized);
  if (!normalized.startsWith("https://") && !isLocal) {
    throw new Error("Solo se permiten servidores HTTPS (o localhost en desarrollo).");
  }
  if (normalized !== getBaseUrl()) {
    setToken(null);
  }
  localStorage.setItem(BASE_URL_KEY, normalized);
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${getBaseUrl()}${path}`, {
    ...init,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Error HTTP ${res.status}`);
  }

  return data as T;
}

export const api = {
  home: () => request<HomePayload>("/api/v1/home"),

  upcoming: (limit = 24) =>
    request<{ items: UpcomingReleaseItem[] }>(`/api/v1/upcoming?limit=${limit}`),

  launcherVersion: () => request<LauncherVersionInfo>("/api/v1/launcher/version"),

  latestReleases: (since?: string, limit = 20) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (since) params.set("since", since);
    return request<{ items: ReleaseNotificationItem[]; server_time: string }>(
      `/api/v1/releases/latest?${params.toString()}`
    );
  },

  catalog: (params: Record<string, string>) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== "")
    ).toString();
    return request<{
      items: MediaCard[];
      meta?: {
        current_page: number;
        per_page: number;
        total: number;
        last_page: number;
        has_more: boolean;
      };
    }>(`/api/v1/catalog${qs ? `?${qs}` : ""}`);
  },

  movie: (slug: string) => request<{ media: MovieDetail }>(`/api/v1/movies/${slug}`),
  series: (slug: string) => request<{ media: SeriesDetail }>(`/api/v1/series/${slug}`),

  login: (email: string, password: string) =>
    request<{ token: string; user: UserProfile }>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password, device_name: "pelismaraton-launcher" }),
    }),

  me: () => request<{ user: UserProfile }>("/api/v1/auth/me"),
  logout: () => request<{ ok: boolean }>("/api/v1/auth/logout", { method: "POST" }),

  createDeviceCode: (payload: { device_name: string; platform: string; app_version: string }) =>
    request<DeviceCodeResponse>("/api/v1/launcher/device-codes", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  pollDeviceCode: (deviceCode: string) =>
    request<DevicePollResponse>("/api/v1/launcher/device-codes/poll", {
      method: "POST",
      body: JSON.stringify({ device_code: deviceCode }),
    }),

  devices: () => request<DevicesPayload>("/api/v1/account/devices"),
  revokeDevice: (deviceId: number) =>
    request<{ ok: boolean }>(`/api/v1/account/devices/${deviceId}`, { method: "DELETE" }),

  heartbeat: (payload: {
    install_id: string;
    app_version?: string;
    platform?: string;
    device_name?: string;
  }) =>
    request<{ ok: boolean }>("/api/v1/launcher/heartbeat", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  consumeTorrent: (torrentId: number) =>
    request<{
      torrent_id: number;
      magnet_link: string | null;
      torrent_file_url: string | null;
      quota: QuotaStatus;
    }>(`/api/v1/torrents/${torrentId}/consume`, { method: "POST" }),

  library: () => request<{ items: MediaCard[] }>("/api/v1/account/library"),
  saveToLibrary: (type: "movie" | "series", id: number) =>
    request<{ saved: boolean }>(`/api/v1/account/library/${type}/${id}`, { method: "POST" }),
  removeFromLibrary: (type: "movie" | "series", id: number) =>
    request<{ saved: boolean }>(`/api/v1/account/library/${type}/${id}`, { method: "DELETE" }),

  requests: () => request<{ items: ContentRequestItem[] }>("/api/v1/account/requests"),
  searchRequests: (q: string, type: "movie" | "series") =>
    request<{ results: RequestSearchResult[] }>(
      `/api/v1/account/requests/search?type=${type}&q=${encodeURIComponent(q)}`
    ),
  createRequest: (payload: {
    title: string;
    type: "movie" | "series";
    year?: number;
    tmdb_id?: number;
    poster_path?: string | null;
    note?: string;
  }) =>
    request<{ item: ContentRequestItem }>("/api/v1/account/requests", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
