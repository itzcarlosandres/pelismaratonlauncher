import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open as openFolderDialog } from "@tauri-apps/plugin-dialog";
import { check as checkAppUpdate, type Update } from "@tauri-apps/plugin-updater";
import { relaunch as relaunchApp } from "@tauri-apps/plugin-process";
import { CommandSearchModal } from "./components/CommandSearchModal";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import {
  AlertCircle,
  ArrowRight,
  ArrowUp,
  Bell,
  Bookmark,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Flame,
  Heart,
  Home,
  Inbox,
  Library,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Magnet,
  Mail,
  Minus,
  Monitor,
  Play,
  RefreshCw,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Square,
  Star,
  Trash2,
  Tv,
  User as UserIcon,
  Wrench,
  X,
} from "lucide-react";
import { api, getBaseUrl, getInstallId, getToken, setBaseUrl, setToken } from "./api";
import type {
  ContentRequestItem,
  DeviceCodeResponse,
  HomePayload,
  LanguageItem,
  LauncherDeviceItem,
  LocalDownloadEntry,
  MediaCard,
  MovieDetail,
  ReleaseNotificationItem,
  RequestSearchResult,
  SeriesDetail,
  TorrentItem,
  UpcomingReleaseItem,
  UserProfile,
  ActiveTorrentTransfer,
} from "./types";

type NavPage = "home" | "explore" | "upcoming" | "library" | "downloads" | "requests" | "profile";

const DOWNLOADS_KEY = "pm_launcher_downloads";

function loadLocalDownloads(): LocalDownloadEntry[] {
  try {
    return JSON.parse(localStorage.getItem(DOWNLOADS_KEY) || "[]");
  } catch {
    return [];
  }
}

function getQualityBadgeClasses(quality?: string | null, qualityColor?: string | null): string {
  const colorMap: Record<string, string> = {
    warning: "border-amber-400/50 bg-amber-950/90 text-amber-200",
    primary: "border-indigo-400/50 bg-indigo-950/90 text-indigo-100",
    info: "border-indigo-400/50 bg-indigo-950/90 text-indigo-200",
    success: "border-emerald-400/50 bg-emerald-950/90 text-emerald-200",
    purple: "border-purple-400/50 bg-purple-950/90 text-purple-200",
    orange: "border-orange-400/50 bg-orange-950/90 text-orange-200",
    rose: "border-pink-400/50 bg-pink-950/90 text-pink-200",
    teal: "border-teal-400/50 bg-teal-950/90 text-teal-200",
    danger: "border-red-400/50 bg-red-950/90 text-red-200",
    gray: "border-slate-400/45 bg-slate-900/90 text-slate-200",
  };

  if (qualityColor && colorMap[qualityColor]) {
    return colorMap[qualityColor];
  }

  const q = (quality || "").toUpperCase();
  if (q.includes("4K") || q.includes("2160")) return colorMap.warning;
  if (q.includes("1080") || q.includes("MICROHD") || q.includes("FULLHD")) return colorMap.primary;
  if (q.includes("720")) return colorMap.info;
  if (q.includes("WEB")) return colorMap.success;
  if (q.includes("BDRIP") || q.includes("BLURAY")) return colorMap.purple;
  if (q.includes("HDRIP")) return colorMap.orange;
  if (q.includes("DVDRIP") || q.includes("DVD")) return colorMap.rose;
  if (q.includes("HDTV")) return colorMap.teal;

  return colorMap.primary;
}

export default function App() {
  const [page, setPage] = useState<NavPage>("home");
  const [history, setHistory] = useState<NavPage[]>(["home"]);
  const [historyIdx, setHistoryIdx] = useState(0);

  const [homeData, setHomeData] = useState<HomePayload | null>(null);
  const [heroIdx, setHeroIdx] = useState(0);
  const [loadingHome, setLoadingHome] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginMode, setLoginMode] = useState<"browser" | "password">("browser");
  const [deviceCodeData, setDeviceCodeData] = useState<DeviceCodeResponse | null>(null);
  const [deviceCodeLoading, setDeviceCodeLoading] = useState(false);
  const [deviceSecondsLeft, setDeviceSecondsLeft] = useState(0);
  const [devicesList, setDevicesList] = useState<LauncherDeviceItem[]>([]);
  const [deviceSlots, setDeviceSlots] = useState<{ used: number; limit: number } | null>(null);
  const [deviceHostName, setDeviceHostName] = useState("PelisMaraton-PC");
  const [profileSection, setProfileSection] = useState<"general" | "downloads" | "notifications" | "account" | "about">("account");
  const [settingsSearch, setSettingsSearch] = useState("");
  const [startingTorrentId, setStartingTorrentId] = useState<number | null>(null);
  const [startedTorrentId, setStartedTorrentId] = useState<number | null>(null);
  const [pendingUpdate, setPendingUpdate] = useState<Update | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [isInstallingUpdate, setIsInstallingUpdate] = useState(false);
  const [updateProgressPct, setUpdateProgressPct] = useState<number | null>(null);
  const [serverOpen, setServerOpen] = useState(false);
  const [serverUrl, setServerUrl] = useState(getBaseUrl());

  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [exploreType, setExploreType] = useState<"all" | "movies" | "series" | "documentales">("all");
  const [exploreGenre, setExploreGenre] = useState("");
  const [exploreQuality, setExploreQuality] = useState("");
  const [exploreLanguage, setExploreLanguage] = useState("");
  const [exploreYear, setExploreYear] = useState("");
  const [exploreSort, setExploreSort] = useState<"latest" | "popular">("latest");
  const [preferredLanguage, setPreferredLanguage] = useState<string>(() => localStorage.getItem("pm_preferred_lang") || "");
  const [exploreItems, setExploreItems] = useState<MediaCard[]>([]);
  const [explorePage, setExplorePage] = useState(1);
  const [exploreMeta, setExploreMeta] = useState<{
    current_page: number;
    total: number;
    last_page: number;
    has_more: boolean;
  } | null>(null);
  const [loadingExplore, setLoadingExplore] = useState(false);
  const [upcomingItems, setUpcomingItems] = useState<UpcomingReleaseItem[]>([]);
  const [loadingUpcoming, setLoadingUpcoming] = useState(false);

  const [selectedDetail, setSelectedDetail] = useState<{
    type: "movie" | "series";
    data: MovieDetail | SeriesDetail;
  } | null>(null);
  const [sidebarSeed, setSidebarSeed] = useState(0);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [activeVideoUrl, setActiveVideoUrl] = useState<string | null>(null);

  const [libraryItems, setLibraryItems] = useState<MediaCard[]>([]);
  const [downloads, setDownloads] = useState<LocalDownloadEntry[]>(loadLocalDownloads);
  const [requests, setRequests] = useState<ContentRequestItem[]>([]);
  const [reqQuery, setReqQuery] = useState("");
  const [reqResults, setReqResults] = useState<RequestSearchResult[]>([]);
  const [loadingReqSearch, setLoadingReqSearch] = useState(false);
  const [reqManualOpen, setReqManualOpen] = useState(false);
  const [reqTitle, setReqTitle] = useState("");
  const [reqType, setReqType] = useState<"movie" | "series">("movie");
  const [reqYear, setReqYear] = useState("");

  const [toast, setToast] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [windowsNotifEnabled, setWindowsNotifEnabled] = useState<boolean>(() => {
    return localStorage.getItem("pm_launcher_notif_enabled") !== "0";
  });
  const [closeToTray, setCloseToTray] = useState<boolean>(() => {
    return localStorage.getItem("pm_launcher_close_to_tray") !== "0";
  });
  const [commandSearchOpen, setCommandSearchOpen] = useState(false);
  const [latestLauncherVersion, setLatestLauncherVersion] = useState<{
    version: string;
    download_url: string;
    notes?: string | null;
  } | null>(null);
  const [downloadMode, setDownloadMode] = useState<"builtin" | "external">(() => {
    return localStorage.getItem("pm_launcher_download_mode") === "external"
      ? "external"
      : "builtin";
  });
  const [downloadDir, setDownloadDir] = useState<string>(() => {
    return localStorage.getItem("pm_launcher_download_dir") || "";
  });
  const [activeTransfers, setActiveTransfers] = useState<ActiveTorrentTransfer[]>([]);
  const [pendingNewCount, setPendingNewCount] = useState(0);
  const [isRefreshingHome, setIsRefreshingHome] = useState(false);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const notifiedCompleteRef = useRef<Set<number>>(new Set());
  const [notifScope, setNotifScope] = useState<"all" | "movie" | "series">(() => {
    const saved = localStorage.getItem("pm_launcher_notif_scope");
    return saved === "movie" || saved === "series" ? saved : "all";
  });
  const [notifIntervalMin, setNotifIntervalMin] = useState<number>(() => {
    const val = Number(localStorage.getItem("pm_launcher_notif_interval") || "2");
    return [2, 5, 15, 30].includes(val) ? val : 2;
  });
  const [notifMaxBatch, setNotifMaxBatch] = useState<number>(() => {
    const val = Number(localStorage.getItem("pm_launcher_notif_max_batch") || "1");
    return [1, 3, 5].includes(val) ? val : 1;
  });
  const [notifMutedUntil, setNotifMutedUntil] = useState<number>(() => {
    return Number(localStorage.getItem("pm_launcher_notif_muted_until") || "0");
  });
  const [notifications, setNotifications] = useState<ReleaseNotificationItem[]>(() => {
    try {
      const raw = localStorage.getItem("pm_launcher_notif_items");
      return raw ? (JSON.parse(raw) as ReleaseNotificationItem[]) : [];
    } catch {
      return [];
    }
  });
  const notifRef = useRef<HTMLDivElement | null>(null);

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const persistNotifications = (items: ReleaseNotificationItem[]) => {
    const trimmed = items.slice(0, 30);
    setNotifications(trimmed);
    localStorage.setItem("pm_launcher_notif_items", JSON.stringify(trimmed));
  };

  const notifyWindows = async (
    title: string,
    body: string,
    imageUrl?: string | null
  ): Promise<boolean> => {
    try {
      await invoke("send_windows_notification", {
        title,
        body,
        imageUrl: imageUrl || null,
      });
      return true;
    } catch {
      try {
        let granted = await isPermissionGranted();
        if (!granted) {
          const perm = await requestPermission();
          granted = perm === "granted";
        }
        if (!granted) return false;
        sendNotification({ title, body });
        return true;
      } catch {
        return false;
      }
    }
  };

  const checkNewReleases = async (silentOnFirstLoad = true) => {
    if (!user || !getToken()) {
      return;
    }

    try {
      const lastSince = localStorage.getItem("pm_launcher_notif_since") || undefined;
      const res = await api.latestReleases(lastSince, 20);
      localStorage.setItem("pm_launcher_notif_since", res.server_time);

      if (!res.items.length) return;

      if (!lastSince && silentOnFirstLoad) {
        persistNotifications(res.items.map((item) => ({ ...item, read: true })));
        return;
      }

      const existingKeys = new Set(notifications.map((n) => `${n.type}:${n.id}`));
      const freshAll = res.items.filter((item) => !existingKeys.has(`${item.type}:${item.id}`));

      if (!freshAll.length) return;

      const fresh =
        notifScope === "all"
          ? freshAll
          : freshAll.filter((item) => item.type === notifScope);

      if (!fresh.length) return;

      persistNotifications([
        ...fresh.map((item) => ({ ...item, read: false })),
        ...notifications,
      ]);
      setPendingNewCount((prev) => prev + fresh.length);

      const isMuted = notifMutedUntil > Date.now();
      if (windowsNotifEnabled && !isMuted) {
        if (fresh.length === 1 || notifMaxBatch === 1) {
          if (fresh.length === 1) {
            const item = fresh[0];
            const label = item.type === "series" ? "Nueva serie" : "Nueva película";
            const qualityText = item.quality ? ` · ${item.quality}` : "";
            await notifyWindows(
              `${label} en PelisMaraton`,
              `${item.title}${item.year ? ` (${item.year})` : ""}${qualityText}`,
              item.poster_url
            );
          } else {
            const preview = fresh
              .slice(0, 3)
              .map((i) => i.title)
              .join(", ");
            await notifyWindows(
              `${fresh.length} nuevos estrenos en PelisMaraton`,
              fresh.length > 3 ? `${preview} y ${fresh.length - 3} más` : preview,
              fresh[0]?.poster_url
            );
          }
        } else {
          for (const item of fresh.slice(0, notifMaxBatch)) {
            const label = item.type === "series" ? "Nueva serie" : "Nueva película";
            const qualityText = item.quality ? ` · ${item.quality}` : "";
            await notifyWindows(
              `${label} en PelisMaraton`,
              `${item.title}${item.year ? ` (${item.year})` : ""}${qualityText}`,
              item.poster_url
            );
          }
        }
      }
    } catch {
      // Silenciar fallos puntuales de red en el polling en segundo plano
    }
  };

  useEffect(() => {
    if (!user || !getToken()) {
      return;
    }

    checkNewReleases(true);
    const timer = window.setInterval(() => {
      checkNewReleases(false);
    }, notifIntervalMin * 60_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, windowsNotifEnabled, notifScope, notifIntervalMin, notifMaxBatch, notifMutedUntil]);

  useEffect(() => {
    if (!notifOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [notifOpen]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const navigate = (next: NavPage) => {
    setSelectedDetail(null);
    setActiveVideoUrl(null);
    setPage(next);
    const sliced = history.slice(0, historyIdx + 1);
    setHistory([...sliced, next]);
    setHistoryIdx(sliced.length);
  };

  const goBack = () => {
    if (selectedDetail) {
      setSelectedDetail(null);
      setActiveVideoUrl(null);
      return;
    }
    if (historyIdx > 0) {
      const nextIdx = historyIdx - 1;
      setHistoryIdx(nextIdx);
      setPage(history[nextIdx]);
    }
  };

  const goForward = () => {
    if (historyIdx < history.length - 1) {
      const nextIdx = historyIdx + 1;
      setHistoryIdx(nextIdx);
      setPage(history[nextIdx]);
    }
  };

  const fetchInitialData = async () => {
    setLoadingHome(true);
    setErrorMsg(null);
    try {
      const payload = await api.home();
      setHomeData(payload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "No se pudo conectar con PelisMaratón.");
    } finally {
      setLoadingHome(false);
    }

    if (getToken()) {
      try {
        const me = await api.me();
        setUser(me.user);
      } catch {
        setToken(null);
        setUser(null);
      }
    }
  };

  const refreshHomeCatalog = async () => {
    if (isRefreshingHome) return;
    setIsRefreshingHome(true);
    setPendingNewCount(0);
    try {
      await fetchInitialData();
      if (selectedDetail) setSelectedDetail(null);
      if (page !== "home") navigate("home");
      mainScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      showToast("Catálogo actualizado");
    } finally {
      setIsRefreshingHome(false);
    }
  };

  useEffect(() => {
    fetchInitialData();
    api
      .launcherVersion()
      .then((info) => {
        if (info.version && info.version !== "0.1.0") {
          setLatestLauncherVersion(info);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    invoke("set_close_to_tray", { enabled: closeToTray }).catch(() => {});
  }, [closeToTray]);

  useEffect(() => {
    if (!downloadDir) {
      invoke<string>("get_default_download_dir")
        .then((dir) => {
          if (dir) {
            setDownloadDir(dir);
            localStorage.setItem("pm_launcher_download_dir", dir);
          }
        })
        .catch(() => {});
    }
  }, [downloadDir]);

  const refreshActiveTransfers = async () => {
    try {
      const list = await invoke<ActiveTorrentTransfer[]>("list_active_torrents");
      setActiveTransfers(list);

      for (const t of list) {
        if (t.state === "completed" && !notifiedCompleteRef.current.has(t.id)) {
          notifiedCompleteRef.current.add(t.id);
          if (windowsNotifEnabled) {
            notifyWindows("Descarga completada", `${t.name} ya está listo en tu carpeta.`, t.poster_url);
          }
          showToast(`Descarga completada: ${t.name}`);
        }
      }
    } catch {
      // Ignorar si corre fuera de Tauri
    }
  };

  useEffect(() => {
    refreshActiveTransfers();
    const shouldPollFast =
      page === "downloads" || activeTransfers.some((t) => t.state === "downloading");
    const timer = window.setInterval(refreshActiveTransfers, shouldPollFast ? 1200 : 5000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, activeTransfers.length, windowsNotifEnabled]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen("launcher://check-releases", () => {
      if (!getToken()) {
        setLoginOpen(true);
        return;
      }
      checkNewReleases(false);
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});
    return () => {
      if (unlisten) unlisten();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    setExplorePage(1);
  }, [exploreType, exploreGenre, exploreQuality, exploreLanguage, exploreYear, exploreSort, searchQuery]);

  useEffect(() => {
    if (page !== "explore") return;
    setLoadingExplore(true);
    api
      .catalog({
        type: exploreType,
        q: searchQuery,
        genre: exploreGenre,
        quality: exploreQuality,
        language: exploreLanguage,
        year: exploreYear,
        sort: exploreSort,
        page: String(explorePage),
        limit: "36",
      })
      .then((res) => {
        setExploreItems(res.items);
        setExploreMeta(res.meta ?? null);
      })
      .catch(() => {
        setExploreItems([]);
        setExploreMeta(null);
      })
      .finally(() => setLoadingExplore(false));
  }, [page, exploreType, exploreGenre, exploreQuality, exploreLanguage, exploreYear, exploreSort, searchQuery, explorePage]);

  useEffect(() => {
    if (page !== "upcoming") return;
    setLoadingUpcoming(true);
    api
      .upcoming(24)
      .then((res) => setUpcomingItems(res.items))
      .catch(() => setUpcomingItems([]))
      .finally(() => setLoadingUpcoming(false));
  }, [page]);

  useEffect(() => {
    if (!user) return;
    if (page === "library") {
      api.library().then((res) => setLibraryItems(res.items)).catch(() => {});
    }
    if (page === "requests" || page === "profile") {
      api.requests().then((res) => setRequests(res.items)).catch(() => {});
    }
    if (page === "profile") {
      api.library().then((res) => setLibraryItems(res.items)).catch(() => {});
      api.me().then((res) => setUser(res.user)).catch(() => {});
      api.devices().then((res) => {
        setDevicesList(res.devices);
        setDeviceSlots({ used: res.slots_used, limit: res.slots_limit });
      }).catch(() => {});
    }
  }, [page, user]);

  useEffect(() => {
    if (!user || page !== "requests") return;
    const trimmed = reqQuery.trim();
    if (trimmed.length < 2) {
      setReqResults([]);
      return;
    }
    const timer = setTimeout(() => {
      setLoadingReqSearch(true);
      api
        .searchRequests(trimmed, reqType)
        .then((res) => setReqResults(res.results))
        .catch(() => setReqResults([]))
        .finally(() => setLoadingReqSearch(false));
    }, 350);
    return () => clearTimeout(timer);
  }, [page, user, reqQuery, reqType]);

  const openMedia = async (item: Pick<MediaCard, "type" | "slug">) => {
    setLoadingDetail(true);
    setActiveVideoUrl(null);
    try {
      if (item.type === "movie") {
        const res = await api.movie(item.slug);
        setSelectedDetail({ type: "movie", data: res.media });
      } else {
        const res = await api.series(item.slug);
        setSelectedDetail({ type: "series", data: res.media });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "No se pudo cargar la ficha");
    } finally {
      setLoadingDetail(false);
    }
  };

  const isNewerVersion = (remote: string, current: string): boolean => {
    const a = remote.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
    const b = current.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if ((a[i] || 0) > (b[i] || 0)) return true;
      if ((a[i] || 0) < (b[i] || 0)) return false;
    }
    return false;
  };

  const runUpdateCheck = async (silent = true) => {
    if (isCheckingUpdate) return;
    setIsCheckingUpdate(true);
    try {
      const update = await checkAppUpdate();
      if (update) {
        setPendingUpdate(update);
        if (!silent) {
          showToast(`Nueva versión v${update.version} disponible`);
        }
      } else if (!silent) {
        showToast("Ya tienes la última versión instalada");
      }
    } catch {
      try {
        const info = await invoke<{ app_version: string }>("get_device_info").catch(() => ({
          app_version: "0.1.1",
        }));
        const remote = await api.launcherVersion();
        if (isNewerVersion(remote.version, info.app_version)) {
          if (!silent) {
            showToast(`Nueva versión v${remote.version} disponible en la web`);
          }
          if (remote.download_url) {
            await invoke("open_external_target", { target: remote.download_url }).catch(() => {});
          }
        } else if (!silent) {
          showToast(`Ya tienes la última versión (v${info.app_version})`);
        }
      } catch {
        if (!silent) {
          showToast("No se pudo comprobar actualizaciones ahora");
        }
      }
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const installPendingUpdate = async () => {
    if (!pendingUpdate || isInstallingUpdate) return;
    setIsInstallingUpdate(true);
    setUpdateProgressPct(0);

    try {
      let downloaded = 0;
      let total = 0;
      await pendingUpdate.downloadAndInstall((event) => {
        if (event.event === "Started") {
          total = event.data.contentLength ?? 0;
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          if (total > 0) {
            setUpdateProgressPct(Math.min(100, Math.round((downloaded / total) * 100)));
          }
        } else if (event.event === "Finished") {
          setUpdateProgressPct(100);
        }
      });

      if (!/Windows/i.test(navigator.userAgent)) {
        await relaunchApp();
      } else {
        showToast("Instalador iniciado. La aplicación se reiniciará en unos segundos...");
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error al instalar la actualización");
      setIsInstallingUpdate(false);
      setUpdateProgressPct(null);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      runUpdateCheck(true);
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const sendHeartbeat = async () => {
      try {
        const info = await invoke<{ device_name: string; platform: string; app_version: string }>("get_device_info").catch(() => ({
          device_name: "PelisMaraton-PC",
          platform: "windows",
          app_version: "0.1.0",
        }));
        await api.heartbeat({
          install_id: getInstallId(),
          app_version: info.app_version,
          platform: info.platform,
          device_name: info.device_name,
        });
      } catch {
        // Silencioso si no hay red
      }
    };

    const initial = setTimeout(sendHeartbeat, 2000);
    const interval = setInterval(sendHeartbeat, 5 * 60 * 1000);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, [user?.id]);

  const prepareBrowserDeviceCode = async (openBrowser = false) => {
    if (deviceCodeLoading) return;
    setLoginError(null);
    setDeviceCodeLoading(true);
    try {
      const info = await invoke<{ device_name: string; platform: string; app_version: string }>("get_device_info").catch(() => ({
        device_name: "PelisMaraton-PC",
        platform: "windows",
        app_version: "0.1.0",
      }));
      setDeviceHostName(info.device_name);
      const res = await api.createDeviceCode(info);
      setDeviceCodeData(res);
      setDeviceSecondsLeft(res.expires_in);
      if (openBrowser) {
        await invoke("open_external_target", { target: res.verification_url }).catch(() => {});
      }
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "No se pudo generar el código de vinculación");
    } finally {
      setDeviceCodeLoading(false);
    }
  };

  useEffect(() => {
    if (!loginOpen) {
      setDeviceCodeData(null);
      setDeviceSecondsLeft(0);
      return;
    }
    if (loginMode === "browser" && !deviceCodeData) {
      prepareBrowserDeviceCode(false);
    }
  }, [loginOpen, loginMode]);

  useEffect(() => {
    if (!loginOpen || loginMode !== "browser" || !deviceCodeData) return;

    const countdown = setInterval(() => {
      setDeviceSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);

    const poller = setInterval(async () => {
      try {
        const res = await api.pollDeviceCode(deviceCodeData.device_code);
        if (res.status === "approved" && res.token && res.user) {
          setToken(res.token);
          setUser(res.user);
          setDeviceCodeData(null);
          setLoginOpen(false);
          showToast(`¡Bienvenido, ${res.user.name}! Dispositivo vinculado`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("rechazada") || msg.includes("expirado")) {
          setLoginError(msg);
          setDeviceCodeData(null);
        }
      }
    }, Math.max(2000, (deviceCodeData.interval || 3) * 1000));

    return () => {
      clearInterval(countdown);
      clearInterval(poller);
    };
  }, [loginOpen, loginMode, deviceCodeData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoggingIn) return;
    setLoginError(null);
    setIsLoggingIn(true);
    try {
      const res = await api.login(loginEmail, loginPass);
      setToken(res.token);
      setUser(res.user);
      setLoginOpen(false);
      setLoginPass("");
      setShowLoginPass(false);
      showToast(`¡Bienvenido, ${res.user.name}!`);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Error al iniciar sesión");
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignorar si ya expiró
    }
    setToken(null);
    setUser(null);
    setPendingNewCount(0);
    setNotifOpen(false);
    showToast("Sesión cerrada");
  };

  const handleDownloadTorrent = async (
    media: Pick<MediaCard, "title" | "poster_url">,
    torrent: TorrentItem
  ) => {
    if (!user) {
      setLoginOpen(true);
      showToast("Inicia sesión para descargar desde el launcher");
      return;
    }

    if (startingTorrentId === torrent.id) {
      return;
    }

    setStartingTorrentId(torrent.id);
    try {
      const res = await api.consumeTorrent(torrent.id);
      setUser((prev) => (prev ? { ...prev, quota: res.quota } : prev));

      let savedLocalPath: string | null = null;
      let usedBuiltin = false;
      const source = res.magnet_link || res.torrent_file_url;

      if (downloadMode === "builtin" && source) {
        await invoke<number>("start_torrent_download", {
          source,
          title: `${media.title} (${torrent.quality})`,
          outputDir: downloadDir || null,
          posterUrl: media.poster_url || null,
        });
        await refreshActiveTransfers();
        usedBuiltin = true;
        showToast(`Descargando en el launcher: ${media.title} (${torrent.quality})`);
      } else if (res.magnet_link) {
        await invoke("open_external_target", { target: res.magnet_link });
        showToast(`Descarga iniciada: ${media.title} (${torrent.quality})`);
      } else if (res.torrent_file_url) {
        try {
          savedLocalPath = await invoke<string>("download_and_open_torrent", {
            url: res.torrent_file_url,
            filename: `${media.title} [${torrent.quality}]`,
          });
          showToast(`Archivo .torrent guardado y abierto: ${media.title}`);
        } catch {
          await invoke("open_external_target", { target: res.torrent_file_url });
          showToast(`Descarga iniciada: ${media.title} (${torrent.quality})`);
        }
      } else {
        showToast("Enlace no disponible");
      }

      if (!usedBuiltin && (res.magnet_link || res.torrent_file_url)) {
        const entry: LocalDownloadEntry = {
          id: `${torrent.id}-${Date.now()}`,
          torrentId: torrent.id,
          title: media.title,
          quality: torrent.quality,
          size: torrent.file_size,
          posterUrl: media.poster_url,
          magnetLink: res.magnet_link,
          torrentFileUrl: res.torrent_file_url,
          localPath: savedLocalPath,
          startedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        };

        const next = [entry, ...downloads.filter((d) => d.torrentId !== torrent.id)].slice(0, 30);
        setDownloads(next);
        localStorage.setItem(DOWNLOADS_KEY, JSON.stringify(next));
      }

      setStartedTorrentId(torrent.id);
      setTimeout(() => {
        setStartedTorrentId((curr) => (curr === torrent.id ? null : curr));
      }, 2200);
    } catch (err) {
      const msg = err instanceof Error ? err.message : typeof err === "string" ? err : "No se pudo iniciar la descarga";
      showToast(msg);
    } finally {
      setStartingTorrentId((curr) => (curr === torrent.id ? null : curr));
    }
  };

  const toggleFavorite = async (item: MediaCard) => {
    if (!user) {
      setLoginOpen(true);
      return;
    }
    const exists = libraryItems.some((x) => x.id === item.id && x.type === item.type);
    try {
      if (exists) {
        await api.removeFromLibrary(item.type, item.id);
        setLibraryItems((prev) => prev.filter((x) => !(x.id === item.id && x.type === item.type)));
        showToast("Quitado de tu biblioteca");
      } else {
        await api.saveToLibrary(item.type, item.id);
        setLibraryItems((prev) => [item, ...prev]);
        showToast("Guardado en tu biblioteca");
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error al actualizar biblioteca");
    }
  };

  const submitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setLoginOpen(true);
      return;
    }
    try {
      const res = await api.createRequest({
        title: reqTitle,
        type: reqType,
        year: reqYear ? Number(reqYear) : undefined,
      });
      setRequests((prev) => [res.item, ...prev.filter((x) => x.id !== res.item.id)]);
      setReqTitle("");
      setReqYear("");
      setReqManualOpen(false);
      showToast("Solicitud enviada al equipo");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error al enviar solicitud");
    }
  };

  const requestFromSearch = async (item: RequestSearchResult) => {
    if (!user) {
      setLoginOpen(true);
      return;
    }
    try {
      const res = await api.createRequest({
        title: item.title,
        type: item.type,
        year: item.year ? Number(item.year) : undefined,
        tmdb_id: item.tmdb_id,
        poster_path: item.poster_path,
      });
      setRequests((prev) => [res.item, ...prev.filter((x) => x.id !== res.item.id)]);
      setReqResults((prev) =>
        prev.map((r) =>
          r.tmdb_id === item.tmdb_id ? { ...r, already_requested: true, request_status: "pending" } : r
        )
      );
      showToast(`¡Solicitado: ${item.title}!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error al enviar solicitud");
    }
  };

  const heroItems = homeData?.hero ?? [];
  const activeHero = heroItems[heroIdx] ?? heroItems[0] ?? null;

  const availableLanguages = useMemo<LanguageItem[]>(() => {
    if (homeData?.languages && homeData.languages.length > 0) {
      return homeData.languages;
    }
    return [
      { code: "lat", name: "Latino", flag: "" },
      { code: "cas", name: "Castellano", flag: "" },
      { code: "eng", name: "Inglés", flag: "" },
    ];
  }, [homeData?.languages]);

  const selectLanguageFilter = (code: string) => {
    setExploreLanguage(code);
    setExploreType("all");
    setExploreGenre("");
    setExploreQuality("");
    setExploreYear("");
    navigate("explore");
  };

  const togglePreferredLanguage = (code: string) => {
    const next = preferredLanguage === code ? "" : code;
    setPreferredLanguage(next);
    if (next) {
      localStorage.setItem("pm_preferred_lang", next);
      showToast(`Idioma preferido: ${formatAudioLabel(next)}`);
    } else {
      localStorage.removeItem("pm_preferred_lang");
      showToast("Idioma preferido restablecido");
    }
  };

  const totalTitles = useMemo(
    () => (homeData ? homeData.counts.movies + homeData.counts.series : 0),
    [homeData]
  );

  const randomSidebarItems = useMemo(() => {
    if (!homeData) return [];
    const pool = [
      ...homeData.recent_movies,
      ...homeData.recent_series,
      ...homeData.popular_movies,
    ];
    const unique = new Map<string, MediaCard>();
    for (const item of pool) {
      const key = `${item.type}-${item.id}`;
      if (
        selectedDetail &&
        selectedDetail.type === item.type &&
        selectedDetail.data.id === item.id
      ) {
        continue;
      }
      if (!unique.has(key)) unique.set(key, item);
    }
    const list = Array.from(unique.values());
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list.slice(0, 8);
  }, [homeData, selectedDetail, sidebarSeed]);

  const appWindow = useMemo(() => {
    try {
      return getCurrentWindow();
    } catch {
      return null;
    }
  }, []);

  if (homeData?.maintenance?.enabled && !user?.is_admin) {
    return (
      <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#080b11] text-slate-100">
        <div
          data-tauri-drag-region
          className="relative z-20 flex h-12 items-center justify-between px-4"
        >
          <span className="text-xs font-extrabold tracking-tight text-slate-300">
            {homeData.brand?.brand_text || "PELISMARATÓN"}
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => appWindow?.minimize()}
              className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.07] hover:text-white"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => appWindow?.close()}
              className="rounded-lg p-2 text-slate-400 hover:bg-rose-500/80 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 animate-pulse rounded-full bg-indigo-500/20 blur-[90px]" />
        <div className="pointer-events-none absolute -bottom-28 -right-24 h-96 w-96 animate-pulse rounded-full bg-indigo-500/20 blur-[90px]" />

        <div className="relative z-10 flex flex-1 items-center justify-center p-6">
          <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-[#111620]/90 p-9 text-center shadow-2xl backdrop-blur-xl">
            <div className="relative mx-auto mb-6 flex h-20 w-20 items-center justify-center">
              <span className="absolute inset-0 animate-spin rounded-full border border-dashed border-indigo-400/50" style={{ animationDuration: "14s" }} />
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-400/35 bg-indigo-500/15 text-indigo-300 shadow-lg shadow-indigo-500/20">
                <Wrench className="h-6 w-6" />
              </div>
            </div>

            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-400/10 px-3.5 py-1 text-[11px] font-bold text-indigo-200">
              <span className="h-2 w-2 animate-ping rounded-full bg-indigo-500" />
              Mantenimiento programado
            </span>

            <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-white">
              {homeData.maintenance.title}
            </h1>
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              {homeData.maintenance.message}
            </p>

            {homeData.maintenance.eta && (
              <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-200">
                <Clock className="h-3.5 w-3.5 text-indigo-400" />
                {homeData.maintenance.eta}
              </div>
            )}

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                onClick={fetchInitialData}
                className="rounded-xl bg-indigo-500 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-indigo-500/25 hover:bg-indigo-400"
              >
                Comprobar de nuevo
              </button>
              <button
                onClick={() => setLoginOpen(true)}
                className="rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                Acceso Admin
              </button>
            </div>
          </div>
        </div>

        {loginOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060a]/80 p-4 backdrop-blur-md"
            onClick={(e) => {
              if (e.target === e.currentTarget) setLoginOpen(false);
            }}
          >
            <form
              onSubmit={handleLogin}
              className="relative w-full max-w-[400px] overflow-hidden rounded-2xl border border-white/[0.1] bg-[#111620] p-7 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.85)]"
            >
              <button
                type="button"
                onClick={() => setLoginOpen(false)}
                aria-label="Cerrar"
                className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg text-[#a3aebf] transition hover:bg-white/[0.06] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="mb-6 flex items-center gap-3.5 pr-8">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-500/15 text-indigo-300">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold tracking-tight text-[#f3f4f8]">
                    Acceso Administrador
                  </h3>
                  <p className="mt-0.5 text-xs text-[#a3aebf]">
                    Inicia sesión con tu cuenta autorizada.
                  </p>
                </div>
              </div>

              {loginError && (
                <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{loginError}</span>
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold text-[#a3aebf]">
                    Correo electrónico
                  </label>
                  <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#080b11] px-3.5 py-2.5 transition focus-within:border-indigo-400/70 focus-within:ring-2 focus-within:ring-indigo-500/20">
                    <Mail className="h-4 w-4 shrink-0 text-[#a3aebf]" />
                    <input
                      type="email"
                      required
                      autoFocus
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="tu@correo.com"
                      className="w-full bg-transparent text-[13px] text-[#f3f4f8] placeholder-[#64748b] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold text-[#a3aebf]">
                    Contraseña
                  </label>
                  <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#080b11] px-3.5 py-2.5 transition focus-within:border-indigo-400/70 focus-within:ring-2 focus-within:ring-indigo-500/20">
                    <Lock className="h-4 w-4 shrink-0 text-[#a3aebf]" />
                    <input
                      type={showLoginPass ? "text" : "password"}
                      required
                      value={loginPass}
                      onChange={(e) => setLoginPass(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-transparent text-[13px] text-[#f3f4f8] placeholder-[#64748b] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPass((v) => !v)}
                      aria-label={showLoginPass ? "Ocultar contraseña" : "Mostrar contraseña"}
                      className="text-[#a3aebf] transition hover:text-white"
                    >
                      {showLoginPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoggingIn}
                  className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 py-2.5 text-[13px] font-bold text-white shadow-[0_10px_24px_-6px_rgba(99,102,241,0.55)] transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isLoggingIn ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verificando...
                    </>
                  ) : (
                    <>
                      Entrar
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#080b11] text-slate-100">
      {/* Sidebar fijo */}
      <aside className="flex w-[236px] shrink-0 flex-col border-r border-white/[0.06] bg-[#0c1018]">
        <div
          data-tauri-drag-region
          className="flex h-15 shrink-0 items-center gap-2.5 border-b border-white/[0.05] px-4"
        >
          {homeData?.brand?.brand_mode === "image" && homeData.brand.logo_url ? (
            <img
              src={homeData.brand.logo_url}
              alt={homeData.brand.logo_alt || "PelisMaratón"}
              className="h-8 max-w-[180px] object-contain"
            />
          ) : (
            <>
              {homeData?.brand?.favicon_url ? (
                <img
                  src={homeData.brand.favicon_url}
                  alt=""
                  className="h-7 w-7 rounded-lg object-contain"
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400 ring-1 ring-indigo-400/30">
                  <Film className="h-4 w-4" />
                </div>
              )}
              <span className="truncate text-[15px] font-extrabold tracking-tight text-[#f3f4f8]">
                {homeData?.brand?.brand_text || "PELISMARATÓN"}
              </span>
            </>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <div className="space-y-1">
            <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
              Catálogo
            </p>
            <SidebarLink
              icon={<Home className="h-4 w-4" />}
              label="Inicio"
              active={page === "home" && !selectedDetail}
              onClick={() => navigate("home")}
            />
            <SidebarLink
              icon={<Compass className="h-4 w-4" />}
              label="Explorar"
              active={page === "explore" && exploreType === "all" && !exploreLanguage && !selectedDetail}
              onClick={() => {
                setExploreType("all");
                setExploreLanguage("");
                navigate("explore");
              }}
            />
            <SidebarLink
              icon={<Film className="h-4 w-4" />}
              label="Películas"
              active={page === "explore" && exploreType === "movies" && !selectedDetail}
              onClick={() => {
                setExploreType("movies");
                setExploreLanguage("");
                navigate("explore");
              }}
            />
            <SidebarLink
              icon={<Tv className="h-4 w-4" />}
              label="Series"
              active={page === "explore" && exploreType === "series" && !selectedDetail}
              onClick={() => {
                setExploreType("series");
                setExploreLanguage("");
                navigate("explore");
              }}
            />
            <SidebarLink
              icon={<Film className="h-4 w-4" />}
              label="Documentales"
              active={page === "explore" && exploreType === "documentales" && !selectedDetail}
              onClick={() => {
                setExploreType("documentales");
                setExploreLanguage("");
                navigate("explore");
              }}
            />
            <SidebarLink
              icon={<Calendar className="h-4 w-4" />}
              label="Estrenos"
              active={page === "upcoming" && !selectedDetail}
              onClick={() => navigate("upcoming")}
            />
          </div>

          <div className="mt-6 space-y-1">
            <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
              Idiomas
            </p>
            {availableLanguages.map((lang) => {
              const isActive = page === "explore" && exploreLanguage === lang.code && !selectedDetail;
              const isPreferred = preferredLanguage === lang.code;
              return (
                <div key={lang.code} className="group/lang relative flex items-center">
                  <SidebarLink
                    icon={<LanguageFlag code={lang.code} fallback={lang.flag} />}
                    label={lang.name}
                    badge={lang.code.toUpperCase()}
                    active={isActive}
                    onClick={() => selectLanguageFilter(lang.code)}
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      togglePreferredLanguage(lang.code);
                    }}
                    title={isPreferred ? "Quitar como idioma preferido" : `Fijar ${lang.name} como idioma preferido`}
                    className={`absolute right-11 rounded-md p-1 transition ${
                      isPreferred
                        ? "text-amber-400 opacity-100"
                        : "text-slate-500 opacity-0 hover:text-amber-300 group-hover/lang:opacity-100"
                    }`}
                  >
                    <Star className={`h-3 w-3 ${isPreferred ? "fill-current" : ""}`} />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="mt-6 space-y-1">
            <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
              Mi espacio
            </p>
            <SidebarLink
              icon={<Library className="h-4 w-4" />}
              label="Biblioteca"
              badge={libraryItems.length > 0 ? String(libraryItems.length) : undefined}
              active={page === "library" && !selectedDetail}
              onClick={() => navigate("library")}
            />
            <SidebarLink
              icon={<Download className="h-4 w-4" />}
              label="Descargas"
              badge={
                activeTransfers.length > 0
                  ? String(activeTransfers.length)
                  : downloads.length > 0
                    ? String(downloads.length)
                    : undefined
              }
              badgeLive={activeTransfers.some((t) => t.state === "downloading")}
              active={page === "downloads" && !selectedDetail}
              onClick={() => navigate("downloads")}
            />
            <SidebarLink
              icon={<Inbox className="h-4 w-4" />}
              label="Solicitudes"
              active={page === "requests" && !selectedDetail}
              onClick={() => navigate("requests")}
            />
          </div>
        </nav>

        <div className="space-y-2 border-t border-white/[0.06] bg-[#090c12]/60 p-3">
          {user ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#111620] p-2.5">
              <button
                onClick={() => navigate("profile")}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                title="Abrir mi perfil"
              >
                {user.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt={user.name}
                    className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                  />
                ) : (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-300 ring-1 ring-indigo-400/30">
                    {user.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#f3f4f8]">{user.name}</p>
                  <p className="truncate text-[11px] font-medium text-indigo-300">
                    {user.membership.label}
                    {user.quota.mode === "free_user" && ` · ${user.quota.remaining}/${user.quota.limit} hoy`}
                  </p>
                </div>
              </button>
              <button
                onClick={handleLogout}
                title="Cerrar sesión"
                className="rounded-lg p-1.5 text-[#a3aebf] transition hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setLoginOpen(true)}
              className="flex w-full items-center gap-2.5 rounded-xl border border-indigo-400/25 bg-indigo-500/10 px-3 py-2.5 text-xs font-semibold text-[#f3f4f8] transition hover:border-indigo-400/45 hover:bg-indigo-500/20"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-500/25 text-indigo-300">
                <LogIn className="h-3.5 w-3.5" />
              </span>
              <span>Iniciar sesión</span>
            </button>
          )}

          <button
            onClick={() => setServerOpen(true)}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-[11px] font-medium text-[#a3aebf] transition hover:bg-white/[0.04] hover:text-[#f3f4f8]"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Server className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{getBaseUrl().replace(/^https?:\/\//, "")}</span>
            </span>
            <span className="ml-2 shrink-0 rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-semibold text-[#a3aebf] tabular-nums">
              v0.1.0
            </span>
          </button>
        </div>
      </aside>

      {/* Área principal */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Barra superior estilo launcher (transparente sobre el hero en Inicio) */}
        <header
          data-tauri-drag-region
          className={`flex h-14 shrink-0 items-center justify-between px-4 transition-colors ${
            !loadingDetail && !selectedDetail && page === "home" && activeHero
              ? "absolute inset-x-0 top-0 z-40 bg-gradient-to-b from-[#080b11]/85 via-[#080b11]/40 to-transparent"
              : "relative z-40 border-b border-white/[0.05] bg-[#080b11]/95"
          }`}
        >
          <div className="flex items-center gap-1.5">
            <button
              onClick={goBack}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.07] hover:text-white"
              title="Atrás"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={goForward}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.07] hover:text-white"
              title="Adelante"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              onClick={refreshHomeCatalog}
              disabled={isRefreshingHome}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.07] hover:text-white disabled:opacity-50"
              title="Recargar inicio"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingHome ? "animate-spin text-indigo-400" : ""}`} />
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              navigate("explore");
            }}
            className="relative mx-4 flex w-full max-w-md items-center"
          >
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
            <input
              ref={searchInputRef}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (page !== "explore") navigate("explore");
              }}
              placeholder={`Buscar en ${totalTitles > 0 ? totalTitles : ""} películas y series`}
              className="w-full rounded-xl border border-white/10 bg-[#111620] py-1.5 pl-9 pr-14 text-xs text-white placeholder-slate-400 outline-none focus:border-indigo-500/60"
            />
            <kbd className="pointer-events-none absolute right-2.5 rounded border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
              Ctrl K
            </kbd>
          </form>

          <div className="flex items-center gap-1">
            {user && (
              <button
                onClick={() => navigate("profile")}
                className={`rounded-lg p-2 transition ${
                  page === "profile" && !selectedDetail
                    ? "bg-white/10 text-indigo-300"
                    : "text-slate-400 hover:bg-white/[0.07] hover:text-white"
                }`}
                title="Mi perfil"
              >
                <UserIcon className="h-4 w-4" />
              </button>
            )}
            <div ref={notifRef} className="relative">
              <button
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative rounded-lg p-2 text-slate-400 hover:bg-white/[0.07] hover:text-white"
                title="Novedades y notificaciones"
              >
                <Bell className="h-4 w-4" />
                {user && unreadNotifCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-extrabold text-white shadow">
                    {unreadNotifCount > 9 ? "9+" : unreadNotifCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-white/10 bg-[#101521] shadow-2xl">
                  {!user ? (
                    <div className="px-5 py-6 text-center">
                      <Bell className="mx-auto h-7 w-7 text-slate-500" />
                      <p className="mt-2.5 text-xs font-semibold text-white">
                        Alertas de estrenos desactivadas
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        Inicia sesión para recibir notificaciones de nuevos estrenos en Windows.
                      </p>
                      <button
                        onClick={() => {
                          setNotifOpen(false);
                          setLoginOpen(true);
                        }}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        Iniciar sesión
                      </button>
                    </div>
                  ) : (
                    <>
                  <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
                    <div>
                      <p className="text-xs font-bold text-white">Novedades</p>
                      <p className="text-[10px] text-slate-400">
                        {unreadNotifCount > 0
                          ? `${unreadNotifCount} sin leer`
                          : "Al día con el catálogo"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {unreadNotifCount > 0 && (
                        <button
                          onClick={() =>
                            persistNotifications(
                              notifications.map((n) => ({ ...n, read: true }))
                            )
                          }
                          className="text-[10px] font-semibold text-indigo-400 hover:text-indigo-300"
                        >
                          Marcar leídas
                        </button>
                      )}
                      <button
                        onClick={() => checkNewReleases(false)}
                        className="rounded-md border border-white/10 px-2 py-1 text-[10px] text-slate-300 hover:bg-white/10"
                      >
                        Actualizar
                      </button>
                    </div>
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-white/[0.06]">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-slate-400">
                        Aún no hay notificaciones registradas.
                      </div>
                    ) : (
                      notifications.map((item) => (
                        <button
                          key={`${item.type}:${item.id}`}
                          onClick={() => {
                            persistNotifications(
                              notifications.map((n) =>
                                n.type === item.type && n.id === item.id
                                  ? { ...n, read: true }
                                  : n
                              )
                            );
                            setNotifOpen(false);
                            openMedia(item);
                          }}
                          className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-white/[0.05] ${
                            !item.read ? "bg-indigo-500/[0.06]" : ""
                          }`}
                        >
                          <img
                            src={item.poster_url}
                            alt={item.title}
                            className="h-12 w-8 shrink-0 rounded object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              {!item.read && (
                                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
                              )}
                              <p className="truncate text-xs font-semibold text-white">
                                {item.title}
                              </p>
                            </div>
                            <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-400">
                              <span>{item.type === "series" ? "Serie" : "Película"}</span>
                              {item.year && <span>· {item.year}</span>}
                              {item.quality && (
                                <span
                                  className={`rounded border px-1 py-0.2 font-semibold ${getQualityBadgeClasses(
                                    item.quality,
                                    item.quality_color
                                  )}`}
                                >
                                  {item.quality}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                    </>
                  )}
                </div>
              )}
            </div>
            <button
              onClick={() => appWindow?.minimize()}
              className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.07] hover:text-white"
              title="Minimizar"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => appWindow?.toggleMaximize()}
              className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.07] hover:text-white"
              title="Maximizar"
            >
              <Square className="h-3 w-3" />
            </button>
            <button
              onClick={() => appWindow?.close()}
              className="rounded-lg p-2 text-slate-400 hover:bg-rose-500/80 hover:text-white"
              title="Cerrar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Contenido scrollable */}
        <main
          ref={mainScrollRef}
          className={`relative flex-1 overflow-y-auto px-6 pb-10 ${
            !loadingDetail && !selectedDetail && page === "home" && activeHero ? "pt-0" : "pt-4"
          }`}
        >
          {pendingNewCount > 0 && (
            <div
              className={`sticky z-30 flex justify-center pointer-events-none ${
                !loadingDetail && !selectedDetail && page === "home" && activeHero ? "top-16 -mb-10" : "top-2 mb-3"
              }`}
            >
              <div className="pointer-events-auto inline-flex items-center gap-3 rounded-full border border-white/15 bg-[#111726]/95 py-1.5 pl-3.5 pr-1.5 shadow-2xl backdrop-blur-md">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                  <ArrowUp className="h-3.5 w-3.5 text-rose-400" />
                  <span className="font-extrabold tabular-nums">{pendingNewCount}</span>
                  <span className="text-slate-300">
                    {pendingNewCount === 1 ? "estreno nuevo" : "estrenos nuevos"}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={refreshHomeCatalog}
                  className="rounded-full bg-rose-500 px-3 py-1 text-[11px] font-extrabold text-white shadow transition hover:bg-rose-400"
                >
                  Ver ahora
                </button>
              </div>
            </div>
          )}
          {errorMsg && (
            <div className="mb-4 flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              <span>{errorMsg}</span>
              <button
                onClick={fetchInitialData}
                className="rounded-lg bg-rose-500/20 px-3 py-1 font-semibold hover:bg-rose-500/30"
              >
                Reintentar
              </button>
            </div>
          )}

          {loadingDetail && (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              Cargando ficha...
            </div>
          )}

          {!loadingDetail && selectedDetail && (
            <MediaDetailView
              detail={selectedDetail}
              user={user}
              activeVideoUrl={activeVideoUrl}
              sidebarItems={randomSidebarItems}
              isSaved={libraryItems.some(
                (x) => x.id === selectedDetail.data.id && x.type === selectedDetail.type
              )}
              onToggleFavorite={() => toggleFavorite(selectedDetail.data)}
              onShuffleSidebar={() => setSidebarSeed((s) => s + 1)}
              onSelectMedia={openMedia}
              onSelectVideo={setActiveVideoUrl}
              onDownload={handleDownloadTorrent}
              startingTorrentId={startingTorrentId}
              startedTorrentId={startedTorrentId}
              preferredLanguage={preferredLanguage}
              onOpenLogin={() => setLoginOpen(true)}
            />
          )}

          {!loadingDetail && !selectedDetail && page === "home" && (
            <>
              {loadingHome ? (
                <div className="-mx-6 mb-7 h-[430px] animate-pulse bg-white/[0.04]" />
              ) : (
                activeHero && (
                  <section className="relative -mx-6 mb-7 flex min-h-[440px] flex-col justify-end overflow-hidden bg-[#080b11] px-8 pb-8 pt-24">
                    <img
                      src={activeHero.backdrop_url}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover object-center opacity-75"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#080b11] via-[#080b11]/75 to-transparent" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#080b11] via-[#080b11]/35 to-[#080b11]/55" />

                    <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
                      <div className="max-w-xl">
                        <span className="inline-block text-[11px] font-bold uppercase tracking-[0.16em] text-indigo-300">
                          {activeHero.quality || "DESTACADO"}
                        </span>
                        <h1 className="mt-2 text-4xl font-extrabold leading-[1.06] tracking-tight text-white sm:text-5xl">
                          {activeHero.title}
                        </h1>
                        <p className="mt-3 line-clamp-2 max-w-lg text-[13px] leading-relaxed text-slate-200/90">
                          {activeHero.synopsis_short}
                        </p>
                        <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs font-medium text-slate-300">
                          {activeHero.size && <span className="tabular-nums">{activeHero.size}</span>}
                          {activeHero.year && <span>· {activeHero.year}</span>}
                          {activeHero.rating && (
                            <span className="inline-flex items-center gap-1 text-amber-300">
                              · <Star className="h-3.5 w-3.5 fill-current" /> {activeHero.rating}
                            </span>
                          )}
                          {activeHero.genres.slice(0, 3).map((g) => (
                            <span key={g.slug}>· {g.name}</span>
                          ))}
                        </div>

                        <div className="mt-6 flex flex-wrap items-center gap-3">
                          <button
                            onClick={() =>
                              user ? openMedia(activeHero) : setLoginOpen(true)
                            }
                            className="inline-flex items-center gap-3 rounded-xl bg-indigo-500 px-5 py-3 text-left text-white shadow-[0_14px_32px_-8px_rgba(99,102,241,0.65)] transition hover:bg-indigo-400"
                          >
                            <Download className="h-4 w-4 shrink-0" />
                            <div>
                              <div className="text-xs font-extrabold leading-tight">
                                {user ? "Descargar" : "Inicia sesión"}
                              </div>
                              <div className="text-[10px] font-semibold opacity-85 tabular-nums">
                                {activeHero.size ? `${activeHero.size} · ` : ""}
                                {activeHero.quality || "HD"}
                              </div>
                            </div>
                          </button>

                          <button
                            onClick={() => openMedia(activeHero)}
                            className="rounded-xl border border-white/15 bg-white/[0.08] px-5 py-3 text-xs font-bold text-white backdrop-blur-md transition hover:bg-white/15"
                          >
                            Ver ficha
                          </button>

                          <button
                            onClick={() => toggleFavorite(activeHero)}
                            className="rounded-xl border border-white/15 bg-white/[0.08] p-3 text-slate-100 backdrop-blur-md transition hover:bg-white/15"
                            title="Guardar en biblioteca"
                          >
                            <Heart className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Miniaturas seleccionables full-bleed */}
                      <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                        {heroItems.slice(0, 5).map((item, idx) => (
                          <button
                            key={item.id}
                            onClick={() => setHeroIdx(idx)}
                            className={`relative h-16 w-28 shrink-0 overflow-hidden rounded-xl border transition-all ${
                              heroIdx === idx
                                ? "border-white/90 shadow-xl ring-1 ring-white/40"
                                : "border-white/15 opacity-60 hover:opacity-100"
                            }`}
                          >
                            <img
                              src={item.backdrop_url || item.poster_url}
                              alt={item.title}
                              className="h-full w-full object-cover"
                            />
                            {heroIdx === idx && (
                              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-white" />
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  </section>
                )
              )}

              {/* Chips de filtros rápidos */}
              {homeData && (
                <div className="mb-7 flex flex-wrap gap-2">
                  {homeData.qualities.slice(0, 5).map((q) => (
                    <button
                      key={q}
                      onClick={() => {
                        setExploreQuality(q);
                        setExploreGenre("");
                        navigate("explore");
                      }}
                      className="rounded-lg border border-white/10 bg-[#111620] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-indigo-400/50 hover:text-white"
                    >
                      {q}
                    </button>
                  ))}
                  {homeData.genres.slice(0, 6).map((g) => (
                    <button
                      key={g.slug}
                      onClick={() => {
                        setExploreGenre(g.slug);
                        setExploreQuality("");
                        navigate("explore");
                      }}
                      className="rounded-lg border border-white/10 bg-[#111620] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-indigo-400/50 hover:text-white"
                    >
                      {g.name}
                    </button>
                  ))}
                </div>
              )}

              {homeData && (
                <div className="space-y-8">
                  <PosterRow
                    title="Películas recientes"
                    subtitle="Últimos estrenos y calidades añadidas"
                    items={homeData.recent_movies}
                    onSelect={openMedia}
                    onViewAll={() => {
                      setExploreType("movies");
                      navigate("explore");
                    }}
                  />
                  <PosterRow
                    title="Series recientes"
                    subtitle="Temporadas y episodios actualizados"
                    items={homeData.recent_series}
                    onSelect={openMedia}
                    onViewAll={() => {
                      setExploreType("series");
                      navigate("explore");
                    }}
                  />
                  <PosterRow
                    title="Más populares"
                    subtitle="Lo más visto en PelisMaratón"
                    items={homeData.popular_movies}
                    onSelect={openMedia}
                    onViewAll={() => {
                      setExploreSort("popular");
                      navigate("explore");
                    }}
                  />
                </div>
              )}
            </>
          )}

          {!loadingDetail && !selectedDetail && page === "explore" && (
            <div>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {(["all", "movies", "series", "documentales"] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setExploreType(t)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        exploreType === t
                          ? "bg-indigo-500 text-white"
                          : "bg-white/[0.06] text-slate-300 hover:bg-white/10"
                      }`}
                    >
                      {t === "all"
                        ? "Todo"
                        : t === "movies"
                          ? "Películas"
                          : t === "series"
                            ? "Series"
                            : "Documentales"}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#111620] p-1">
                    <button
                      type="button"
                      onClick={() => setExploreLanguage("")}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                        exploreLanguage === ""
                          ? "bg-indigo-500 text-white"
                          : "text-slate-300 hover:bg-white/[0.06]"
                      }`}
                    >
                      Todos
                    </button>
                    {availableLanguages.map((lang) => (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => setExploreLanguage(exploreLanguage === lang.code ? "" : lang.code)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                          exploreLanguage === lang.code
                            ? "bg-indigo-500 text-white"
                            : "text-slate-300 hover:bg-white/[0.06]"
                        }`}
                      >
                        <LanguageFlag code={lang.code} fallback={lang.flag} />
                        <span>{lang.code.toUpperCase()}</span>
                      </button>
                    ))}
                  </div>
                  <select
                    value={exploreQuality}
                    onChange={(e) => setExploreQuality(e.target.value)}
                    className="rounded-lg border border-white/10 bg-[#111620] px-3 py-1.5 text-xs text-slate-200"
                  >
                    <option value="">Todas las calidades</option>
                    {homeData?.qualities.map((q) => (
                      <option key={q} value={q}>
                        {q}
                      </option>
                    ))}
                  </select>
                  <select
                    value={exploreYear}
                    onChange={(e) => setExploreYear(e.target.value)}
                    className="rounded-lg border border-white/10 bg-[#111620] px-3 py-1.5 text-xs text-slate-200"
                  >
                    <option value="">Todos los años</option>
                    {homeData?.years?.map((y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>
                  <select
                    value={exploreGenre}
                    onChange={(e) => setExploreGenre(e.target.value)}
                    className="rounded-lg border border-white/10 bg-[#111620] px-3 py-1.5 text-xs text-slate-200"
                  >
                    <option value="">Todos los géneros</option>
                    {homeData?.genres.map((g) => (
                      <option key={g.slug} value={g.slug}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {loadingExplore ? (
                <p className="text-xs text-slate-400">Buscando en el catálogo...</p>
              ) : exploreItems.length === 0 ? (
                <p className="text-xs text-slate-400">No se encontraron títulos con esos filtros.</p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                    {exploreItems.map((item) => (
                      <PosterCard key={`${item.type}-${item.id}`} item={item} onSelect={openMedia} />
                    ))}
                  </div>
                  {exploreMeta && exploreMeta.last_page > 1 && (
                    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#111620] px-4 py-3 text-xs">
                      <span className="text-slate-400 tabular-nums">
                        Página <strong className="text-white">{exploreMeta.current_page}</strong> de{" "}
                        <strong className="text-white">{exploreMeta.last_page}</strong> ·{" "}
                        {exploreMeta.total} títulos
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={exploreMeta.current_page <= 1}
                          onClick={() => setExplorePage((p) => Math.max(1, p - 1))}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.05] px-3 py-1.5 font-semibold text-slate-200 transition hover:bg-white/10 disabled:opacity-40"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                          Anterior
                        </button>
                        <button
                          type="button"
                          disabled={!exploreMeta.has_more}
                          onClick={() => setExplorePage((p) => p + 1)}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-500 px-3 py-1.5 font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-40"
                        >
                          Siguiente
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {!loadingDetail && !selectedDetail && page === "upcoming" && (
            <div>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-white">Próximos estrenos</h2>
                  <p className="text-xs text-slate-400">
                    Calendario de lanzamientos próximos en cines y streaming
                  </p>
                </div>
              </div>

              {loadingUpcoming ? (
                <p className="text-xs text-slate-400">Cargando próximos estrenos...</p>
              ) : upcomingItems.length === 0 ? (
                <p className="text-xs text-slate-400">No hay estrenos próximos disponibles ahora mismo.</p>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                  {upcomingItems.map((item) => (
                    <div
                      key={`${item.type}-${item.tmdb_id}`}
                      className="group flex flex-col text-left"
                    >
                      <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-white/[0.08] bg-[#111620]">
                        <img
                          src={item.poster_url}
                          alt={item.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                        <div className="absolute inset-x-0 top-0 flex items-center justify-between p-2">
                          <span className="rounded border border-indigo-400/40 bg-indigo-950/90 px-1.5 py-0.5 text-[10px] font-bold text-indigo-100 backdrop-blur">
                            {item.release_label}
                          </span>
                          <span className="rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-slate-200">
                            {item.type === "movie" ? "Película" : "Serie"}
                          </span>
                        </div>
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-2 pt-6">
                          {item.available ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSearchQuery(item.title);
                                setExploreType(item.type === "movie" ? "movies" : "series");
                                navigate("explore");
                              }}
                              className="w-full rounded-lg bg-emerald-500/90 px-2 py-1 text-[10px] font-bold text-slate-950 transition hover:bg-emerald-400"
                            >
                              Disponible en catálogo
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setReqTitle(item.title);
                                setReqType(item.type);
                                setReqYear(item.year ? String(item.year) : "");
                                setReqManualOpen(true);
                                navigate("requests");
                              }}
                              className="w-full rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur transition hover:bg-indigo-500"
                            >
                              Solicitar título
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="mt-2 truncate text-xs font-semibold text-slate-100">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {item.year ?? ""} {item.rating ? `· ★ ${item.rating}` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {!loadingDetail && !selectedDetail && page === "library" && (
            <div>
              <h2 className="mb-4 text-lg font-bold text-white">Mi Biblioteca</h2>
              {!user ? (
                <EmptyState
                  icon={<Bookmark className="h-8 w-8 text-indigo-400" />}
                  text="Inicia sesión para ver tus películas y series guardadas."
                  actionLabel="Iniciar sesión"
                  onAction={() => setLoginOpen(true)}
                />
              ) : libraryItems.length === 0 ? (
                <p className="text-xs text-slate-400">Tu biblioteca está vacía todavía.</p>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {libraryItems.map((item) => (
                    <PosterCard key={`${item.type}-${item.id}`} item={item} onSelect={openMedia} />
                  ))}
                </div>
              )}
            </div>
          )}

          {!loadingDetail && !selectedDetail && page === "downloads" && (
            <div className="mx-auto max-w-5xl space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-white">Descargas recientes</h2>
                  <p className="text-xs text-slate-400">
                    Historial local de torrents y enlaces magnet iniciados desde el launcher.
                  </p>
                </div>

                {downloads.length > 0 && (
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-lg border border-white/10 bg-[#111620] px-3 py-1.5 text-[11px] font-semibold text-slate-300 tabular-nums">
                      {downloads.length} {downloads.length === 1 ? "descarga" : "descargas"}
                    </span>
                    <button
                      onClick={() => {
                        setDownloads([]);
                        localStorage.removeItem(DOWNLOADS_KEY);
                        showToast("Historial de descargas vaciado");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-1.5 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Limpiar historial
                    </button>
                  </div>
                )}
              </div>

              {activeTransfers.length > 0 && (
                <div className="mb-6 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-indigo-400">
                      Descargas integradas (P2P) · {activeTransfers.length}
                    </h2>
                    {downloadDir && (
                      <button
                        onClick={() => invoke("open_folder_path", { path: downloadDir })}
                        className="text-[11px] font-semibold text-slate-300 hover:text-white"
                      >
                        Abrir carpeta de descargas ›
                      </button>
                    )}
                  </div>
                  {activeTransfers.map((t) => {
                    const mbDown = (t.downloaded_bytes / (1024 * 1024)).toFixed(1);
                    const mbTotal =
                      t.total_bytes > 0 ? (t.total_bytes / (1024 * 1024)).toFixed(1) : "—";
                    const speedMb = (t.download_speed_bps / (1024 * 1024)).toFixed(2);
                    return (
                      <div
                        key={t.id}
                        className="rounded-2xl border border-indigo-400/20 bg-[#111620] p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            {t.poster_url && (
                              <img
                                src={t.poster_url}
                                alt={t.name}
                                className="h-14 w-10 shrink-0 rounded-lg border border-white/10 object-cover"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-white">{t.name}</p>
                              <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                                {t.progress_pct.toFixed(1)}% · {mbDown} / {mbTotal} MB
                                {t.state === "downloading" && ` · ${speedMb} MB/s · ${t.peers} peers`}
                                {t.state === "paused" && " · En pausa"}
                                {t.state === "completed" && " · Completado"}
                                {t.state === "error" && ` · Error: ${t.error || "desconocido"}`}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {t.state === "downloading" && (
                              <button
                                onClick={async () => {
                                  await invoke("pause_torrent", { id: t.id });
                                  refreshActiveTransfers();
                                }}
                                className="rounded-lg border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                              >
                                Pausar
                              </button>
                            )}
                            {t.state === "paused" && (
                              <button
                                onClick={async () => {
                                  await invoke("resume_torrent", { id: t.id });
                                  refreshActiveTransfers();
                                }}
                                className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-400"
                              >
                                Reanudar
                              </button>
                            )}
                            <button
                              onClick={() => invoke("open_folder_path", { path: t.output_path })}
                              className="rounded-lg border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                            >
                              Carpeta
                            </button>
                            <button
                              onClick={async () => {
                                await invoke("remove_torrent", { id: t.id, deleteFiles: false });
                                refreshActiveTransfers();
                              }}
                              title="Quitar descarga"
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-rose-300"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
                          <div
                            className={`h-full rounded-full transition-all ${
                              t.state === "completed"
                                ? "bg-emerald-400"
                                : t.state === "error"
                                  ? "bg-rose-500"
                                  : t.state === "paused"
                                    ? "bg-amber-400"
                                    : "bg-indigo-500"
                            }`}
                            style={{ width: `${Math.min(100, t.progress_pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {downloads.length === 0 && activeTransfers.length === 0 ? (
                <EmptyState
                  icon={<Download className="h-8 w-8 text-indigo-400" />}
                  text="Todavía no has iniciado descargas desde el launcher. Explora el catálogo para empezar."
                  actionLabel="Explorar catálogo"
                  onAction={() => navigate("explore")}
                />
              ) : (
                <div className="space-y-2.5">
                  {downloads.map((d) => (
                    <div
                      key={d.id}
                      className="group flex flex-col justify-between gap-4 rounded-2xl border border-white/[0.07] bg-[#111620] p-3.5 transition hover:border-white/15 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <img
                          src={d.posterUrl}
                          alt={d.title}
                          className="h-16 w-11 shrink-0 rounded-lg border border-white/10 object-cover"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-white">{d.title}</p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="rounded-md bg-indigo-400/15 px-2 py-0.5 font-bold text-indigo-300">
                              {d.quality}
                            </span>
                            {d.size && (
                              <span className="rounded-md bg-white/[0.06] px-2 py-0.5 font-semibold text-slate-200 tabular-nums">
                                {d.size}
                              </span>
                            )}
                            <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300">
                              {d.magnetLink ? "Magnet P2P" : "Archivo .torrent"}
                            </span>
                            <span className="inline-flex items-center gap-1 text-slate-400 tabular-nums">
                              <Clock className="h-3 w-3" />
                              {d.startedAt}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {d.magnetLink && (
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(d.magnetLink!);
                              showToast("Enlace Magnet copiado");
                            }}
                            title="Copiar enlace Magnet"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copiar</span>
                          </button>
                        )}
                        {d.localPath && (
                          <button
                            onClick={async () => {
                              try {
                                await invoke("reveal_in_folder", { path: d.localPath });
                              } catch (err) {
                                showToast(
                                  typeof err === "string" ? err : "No se encontró el archivo"
                                );
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10"
                          >
                            <span>Abrir carpeta</span>
                          </button>
                        )}
                        <button
                          onClick={async () => {
                            const target = d.magnetLink || d.torrentFileUrl || "";
                            if (!target) return;
                            try {
                              await invoke("open_external_target", { target });
                            } catch (err) {
                              showToast(typeof err === "string" ? err : "No se pudo abrir el enlace");
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-400"
                        >
                          <Magnet className="h-3.5 w-3.5" />
                          <span>Abrir enlace</span>
                        </button>
                        <button
                          onClick={() => {
                            const next = downloads.filter((item) => item.id !== d.id);
                            setDownloads(next);
                            localStorage.setItem(DOWNLOADS_KEY, JSON.stringify(next));
                          }}
                          title="Quitar del historial"
                          className="rounded-xl p-2 text-slate-500 transition hover:bg-white/10 hover:text-rose-300"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {!loadingDetail && !selectedDetail && page === "requests" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-white">Solicitar película o serie</h2>
                  <p className="text-xs text-slate-400">
                    Busca en vivo el título que deseas y solicítalo con un clic.
                  </p>
                </div>
                {user && (
                  <button
                    onClick={() => setReqManualOpen((v) => !v)}
                    className="rounded-lg border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                  >
                    {reqManualOpen ? "Ocultar formulario manual" : "Solicitud manual"}
                  </button>
                )}
              </div>

              {!user ? (
                <EmptyState
                  icon={<Inbox className="h-8 w-8 text-indigo-400" />}
                  text="Inicia sesión para buscar y enviar solicitudes de títulos al equipo."
                  actionLabel="Iniciar sesión"
                  onAction={() => setLoginOpen(true)}
                />
              ) : (
                <>
                  {/* Buscador en vivo */}
                  <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/[0.07] bg-[#111620] p-4">
                    <div className="flex rounded-xl bg-[#080b11] p-1">
                      {(["movie", "series"] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setReqType(t)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                            reqType === t
                              ? "bg-indigo-500 text-white"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          {t === "movie" ? "Películas" : "Series"}
                        </button>
                      ))}
                    </div>

                    <div className="relative min-w-[240px] flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        value={reqQuery}
                        onChange={(e) => setReqQuery(e.target.value)}
                        placeholder={`Escribe el nombre de la ${reqType === "movie" ? "película" : "serie"} (ej. Avatar, Breaking Bad)...`}
                        className="w-full rounded-xl border border-white/10 bg-[#080b11] py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500/60"
                      />
                    </div>
                  </div>

                  {/* Resultados en Grid */}
                  {loadingReqSearch && (
                    <p className="text-xs text-slate-400">Buscando coincidencias en vivo...</p>
                  )}

                  {!loadingReqSearch && reqQuery.trim().length >= 2 && reqResults.length === 0 && (
                    <p className="text-xs text-slate-400">
                      No encontramos resultados para «{reqQuery}». Puedes usar el botón{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setReqTitle(reqQuery);
                          setReqManualOpen(true);
                        }}
                        className="font-semibold text-indigo-400 underline"
                      >
                        Solicitud manual
                      </button>
                      .
                    </p>
                  )}

                  {reqResults.length > 0 && (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                      {reqResults.map((item) => {
                        const alreadyRequested =
                          item.already_requested ||
                          requests.some(
                            (r) =>
                              (r.status === "pending" || r.status === "reviewing") &&
                              ((r.tmdb_id && r.tmdb_id === item.tmdb_id) ||
                                (r.type === item.type &&
                                  r.title.toLowerCase().trim() === item.title.toLowerCase().trim()))
                          );

                        return (
                          <div
                            key={`${item.type}-${item.tmdb_id}`}
                            className="flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#111620]"
                          >
                            <div className="relative aspect-[2/3] bg-[#080b11]">
                              {item.poster_url ? (
                                <img
                                  src={item.poster_url}
                                  alt={item.title}
                                  loading="lazy"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center text-slate-600">
                                  <Film className="h-8 w-8" />
                                </div>
                              )}
                              {item.year && (
                                <span className="absolute left-2 top-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-slate-200">
                                  {item.year}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-1 flex-col justify-between p-2.5">
                              <p className="line-clamp-2 text-xs font-semibold text-white">
                                {item.title}
                              </p>
                              {item.available_slug ? (
                                <button
                                  onClick={() =>
                                    openMedia({ type: item.type, slug: item.available_slug! })
                                  }
                                  className="mt-2.5 w-full rounded-lg bg-emerald-500/20 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/30"
                                >
                                  Ya disponible · Ver
                                </button>
                              ) : alreadyRequested ? (
                                <span className="mt-2.5 block w-full rounded-lg border border-amber-400/30 bg-amber-500/15 py-1.5 text-center text-[11px] font-bold text-amber-300">
                                  ✓ Ya solicitado
                                </span>
                              ) : (
                                <button
                                  onClick={() => requestFromSearch(item)}
                                  className="mt-2.5 w-full rounded-lg bg-indigo-500 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-400"
                                >
                                  Solicitar
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {reqManualOpen && (
                    <form
                      onSubmit={submitRequest}
                      className="grid max-w-2xl gap-3 rounded-2xl border border-white/[0.06] bg-[#111620] p-4 sm:grid-cols-4"
                    >
                      <input
                        required
                        value={reqTitle}
                        onChange={(e) => setReqTitle(e.target.value)}
                        placeholder="Título exacto"
                        className="rounded-lg border border-white/10 bg-[#080b11] px-3 py-2 text-xs text-white sm:col-span-2"
                      />
                      <select
                        value={reqType}
                        onChange={(e) => setReqType(e.target.value as "movie" | "series")}
                        className="rounded-lg border border-white/10 bg-[#080b11] px-3 py-2 text-xs text-white"
                      >
                        <option value="movie">Película</option>
                        <option value="series">Serie</option>
                      </select>
                      <input
                        value={reqYear}
                        onChange={(e) => setReqYear(e.target.value)}
                        placeholder="Año"
                        type="number"
                        className="rounded-lg border border-white/10 bg-[#080b11] px-3 py-2 text-xs text-white"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-indigo-500 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-400 sm:col-span-4"
                      >
                        Enviar solicitud manual
                      </button>
                    </form>
                  )}

                  {requests.length > 0 && (
                    <div className="max-w-3xl space-y-2 pt-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Tus solicitudes recientes
                      </h3>
                      {requests.map((r) => {
                        const statusLabel =
                          r.status === "available"
                            ? "Disponible"
                            : r.status === "reviewing"
                              ? "En revisión"
                              : r.status === "rejected"
                                ? "Rechazado"
                                : "Pendiente";
                        const statusClass =
                          r.status === "available"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : r.status === "reviewing"
                              ? "bg-indigo-500/15 text-indigo-300"
                              : r.status === "rejected"
                                ? "bg-rose-500/15 text-rose-300"
                                : "bg-amber-500/15 text-amber-300";

                        return (
                          <div
                            key={r.id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#111620] p-3 text-xs"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {r.poster_path ? (
                                <img
                                  src={`https://image.tmdb.org/t/p/w92${r.poster_path}`}
                                  alt={r.title}
                                  className="h-12 w-8 shrink-0 rounded object-cover"
                                />
                              ) : (
                                <div className="flex h-12 w-8 shrink-0 items-center justify-center rounded bg-white/5 text-slate-500">
                                  <Film className="h-4 w-4" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <strong className="block truncate text-white">{r.title}</strong>
                                <span className="text-[11px] text-slate-400">
                                  {r.type === "movie" ? "Película" : "Serie"}
                                  {r.year ? ` · ${r.year}` : ""}
                                  {r.note ? ` · ${r.note}` : ""}
                                </span>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              {r.available_slug && (
                                <button
                                  onClick={() => openMedia({ type: r.type, slug: r.available_slug! })}
                                  className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/30"
                                >
                                  Ver ficha
                                </button>
                              )}
                              <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${statusClass}`}>
                                {statusLabel}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {!loadingDetail && !selectedDetail && page === "profile" && (
            <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[230px_minmax(0,1fr)]">
              {/* Navegación izquierda estilo Ajustes */}
              <aside className="flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#111620] px-3 py-2 focus-within:border-indigo-400/60">
                    <Search className="h-3.5 w-3.5 shrink-0 text-[#64748b]" />
                    <input
                      type="text"
                      value={settingsSearch}
                      onChange={(e) => setSettingsSearch(e.target.value)}
                      placeholder="Buscar en ajustes"
                      className="w-full bg-transparent text-xs text-white placeholder-[#64748b] focus:outline-none"
                    />
                  </div>

                  <nav className="space-y-1">
                    {[
                      { id: "general" as const, label: "General", icon: <Settings className="h-4 w-4" />, keywords: "general bandeja servidor" },
                      { id: "downloads" as const, label: "Descargas", icon: <Download className="h-4 w-4" />, keywords: "descargas carpeta motor p2p cuota" },
                      { id: "notifications" as const, label: "Notificaciones", icon: <Bell className="h-4 w-4" />, keywords: "notificaciones windows avisos" },
                    ]
                      .filter((item) => !settingsSearch.trim() || `${item.label} ${item.keywords}`.toLowerCase().includes(settingsSearch.toLowerCase()))
                      .map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setProfileSection(item.id)}
                          className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                            profileSection === item.id
                              ? "border border-indigo-400/25 bg-indigo-500/15 text-white"
                              : "border border-transparent text-[#a3aebf] hover:bg-white/[0.04] hover:text-white"
                          }`}
                        >
                          <span className={profileSection === item.id ? "text-indigo-400" : "text-[#a3aebf]"}>
                            {item.icon}
                          </span>
                          <span>{item.label}</span>
                        </button>
                      ))}

                    <div className="my-2 border-t border-white/[0.06]" />

                    {[
                      { id: "account" as const, label: "Cuenta y dispositivos", icon: <Monitor className="h-4 w-4" />, keywords: "cuenta perfil membresia dispositivos" },
                      { id: "about" as const, label: "Acerca de", icon: <Sparkles className="h-4 w-4" />, keywords: "acerca version actualizaciones" },
                    ]
                      .filter((item) => !settingsSearch.trim() || `${item.label} ${item.keywords}`.toLowerCase().includes(settingsSearch.toLowerCase()))
                      .map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setProfileSection(item.id)}
                          className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                            profileSection === item.id
                              ? "border border-indigo-400/25 bg-indigo-500/15 text-white"
                              : "border border-transparent text-[#a3aebf] hover:bg-white/[0.04] hover:text-white"
                          }`}
                        >
                          <span className={profileSection === item.id ? "text-indigo-400" : "text-[#a3aebf]"}>
                            {item.icon}
                          </span>
                          <span>{item.label}</span>
                        </button>
                      ))}
                  </nav>
                </div>

                <p className="flex items-center gap-1.5 px-2 text-[11px] font-medium text-emerald-400">
                  <Check className="h-3.5 w-3.5 shrink-0" />
                  <span>Los cambios se guardan automáticamente</span>
                </p>
              </aside>

              {/* Contenido derecho */}
              <div className="min-w-0 space-y-6">
                {profileSection === "general" && (
                  <>
                    <div>
                      <h2 className="text-2xl font-extrabold tracking-tight text-white">General</h2>
                      <p className="mt-1 text-xs text-[#a3aebf]">
                        Comportamiento de cierre, bandeja del sistema y servidor conectado.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[#a3aebf]">Inicio y cierre</p>
                      <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#111620]">
                        <div className="flex items-center justify-between gap-4 px-5 py-4">
                          <div>
                            <p className="text-xs font-bold text-white">Seguir en la bandeja al cerrar</p>
                            <p className="mt-0.5 text-[11px] text-[#a3aebf]">
                              Mantiene el launcher activo junto al reloj para continuar descargas P2P y recibir estrenos.
                            </p>
                          </div>
                          <ToggleSwitch
                            checked={closeToTray}
                            onChange={(next) => {
                              setCloseToTray(next);
                              localStorage.setItem("pm_launcher_close_to_tray", next ? "1" : "0");
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[#a3aebf]">Conexión</p>
                      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#111620] px-5 py-4">
                        <div>
                          <p className="text-xs font-bold text-white">Web vinculada</p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#a3aebf]">{getBaseUrl()}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setServerOpen(true)}
                          className="rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
                        >
                          Cambiar servidor
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {profileSection === "downloads" && (
                  <>
                    <div>
                      <h2 className="text-2xl font-extrabold tracking-tight text-white">Descargas</h2>
                      <p className="mt-1 text-xs text-[#a3aebf]">
                        Configura el motor torrent, la carpeta de destino y revisa tu cuota diaria.
                      </p>
                    </div>

                    <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#111620]">
                      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                        <div>
                          <p className="text-xs font-bold text-white">Motor de descargas</p>
                          <p className="mt-0.5 text-[11px] text-[#a3aebf]">
                            Descarga directamente dentro del launcher o envía el enlace a tu cliente externo.
                          </p>
                        </div>
                        <select
                          value={downloadMode}
                          onChange={(e) => {
                            const mode = e.target.value === "external" ? "external" : "builtin";
                            setDownloadMode(mode);
                            localStorage.setItem("pm_launcher_download_mode", mode);
                          }}
                          className="rounded-xl border border-white/10 bg-[#080b11] px-3 py-2 text-xs font-semibold text-white"
                        >
                          <option value="builtin">Dentro del launcher (P2P integrado)</option>
                          <option value="external">Cliente externo (qBittorrent / uTorrent)</option>
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-white">Carpeta de destino</p>
                          <p className="mt-0.5 truncate font-mono text-[11px] text-[#a3aebf]">
                            {downloadDir || "Descargas/PelisMaraton"}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const picked = await openFolderDialog({
                                  directory: true,
                                  multiple: false,
                                  title: "Selecciona la carpeta donde guardar tus descargas",
                                });
                                if (typeof picked === "string" && picked.trim() !== "") {
                                  setDownloadDir(picked);
                                  localStorage.setItem("pm_launcher_download_dir", picked);
                                  showToast("Carpeta de descargas actualizada");
                                }
                              } catch {
                                showToast("No se pudo abrir el selector de carpetas");
                              }
                            }}
                            className="rounded-xl bg-indigo-500 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-indigo-400"
                          >
                            Elegir carpeta
                          </button>
                          {downloadDir && (
                            <button
                              type="button"
                              onClick={() => invoke("open_folder_path", { path: downloadDir })}
                              className="rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
                            >
                              Abrir
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                        <div>
                          <p className="text-xs font-bold text-white">Cuota diaria de descargas</p>
                          <p className="mt-0.5 text-[11px] text-[#a3aebf]">
                            {!user
                              ? "Inicia sesión para ver tu cuota"
                              : user.quota.mode === "unlimited"
                                ? "Descargas ilimitadas activas"
                                : `${user.quota.remaining} de ${user.quota.limit} disponibles hoy`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate("downloads")}
                          className="rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
                        >
                          Ver descargas ({downloads.length})
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {profileSection === "notifications" && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-2xl font-extrabold tracking-tight text-white">Notificaciones</h2>
                        <p className="mt-1 text-xs text-[#a3aebf]">
                          Elige qué estrenos te avisa Windows y cada cuánto tiempo.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await notifyWindows(
                            "PelisMaraton Launcher",
                            "Las notificaciones de Windows están activas."
                          );
                          showToast(
                            ok
                              ? "Notificación de prueba enviada a Windows"
                              : "Activa los permisos de notificación en Windows"
                          );
                        }}
                        className="rounded-xl border border-indigo-400/30 bg-indigo-500/15 px-3.5 py-2 text-xs font-semibold text-indigo-300 transition hover:bg-indigo-500/25"
                      >
                        Probar notificación
                      </button>
                    </div>

                    <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#111620]">
                      <div className="flex items-center justify-between gap-4 px-5 py-4">
                        <div>
                          <p className="text-xs font-bold text-white">Notificaciones de Windows</p>
                          <p className="mt-0.5 text-[11px] text-[#a3aebf]">
                            Muestra avisos nativos en el escritorio cuando se publiquen estrenos nuevos.
                          </p>
                        </div>
                        <ToggleSwitch
                          checked={windowsNotifEnabled}
                          onChange={(next) => {
                            setWindowsNotifEnabled(next);
                            localStorage.setItem("pm_launcher_notif_enabled", next ? "1" : "0");
                          }}
                        />
                      </div>

                      {windowsNotifEnabled && (
                        <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
                          <div>
                            <label className="mb-1.5 block text-[11px] font-semibold text-[#a3aebf]">
                              Contenido
                            </label>
                            <select
                              value={notifScope}
                              onChange={(e) => {
                                const val = e.target.value as "all" | "movie" | "series";
                                setNotifScope(val);
                                localStorage.setItem("pm_launcher_notif_scope", val);
                              }}
                              className="w-full rounded-xl border border-white/10 bg-[#080b11] px-3 py-2 text-xs text-white"
                            >
                              <option value="all">Películas y Series</option>
                              <option value="movie">Solo Películas</option>
                              <option value="series">Solo Series</option>
                            </select>
                          </div>

                          <div>
                            <label className="mb-1.5 block text-[11px] font-semibold text-[#a3aebf]">
                              Revisar cada
                            </label>
                            <select
                              value={notifIntervalMin}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setNotifIntervalMin(val);
                                localStorage.setItem("pm_launcher_notif_interval", String(val));
                              }}
                              className="w-full rounded-xl border border-white/10 bg-[#080b11] px-3 py-2 text-xs text-white"
                            >
                              <option value={2}>2 minutos</option>
                              <option value={5}>5 minutos</option>
                              <option value={15}>15 minutos</option>
                              <option value={30}>30 minutos</option>
                            </select>
                          </div>

                          <div>
                            <label className="mb-1.5 block text-[11px] font-semibold text-[#a3aebf]">
                              Límite por lote
                            </label>
                            <select
                              value={notifMaxBatch}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setNotifMaxBatch(val);
                                localStorage.setItem("pm_launcher_notif_max_batch", String(val));
                              }}
                              className="w-full rounded-xl border border-white/10 bg-[#080b11] px-3 py-2 text-xs text-white"
                            >
                              <option value={1}>1 aviso resumen</option>
                              <option value={3}>Máx. 3 avisos</option>
                              <option value={5}>Máx. 5 avisos</option>
                            </select>
                          </div>

                          <div>
                            <label className="mb-1.5 block text-[11px] font-semibold text-[#a3aebf]">
                              Silenciar
                            </label>
                            <select
                              value={notifMutedUntil > Date.now() ? "muted" : "active"}
                              onChange={(e) => {
                                const val = e.target.value;
                                const until =
                                  val === "1h"
                                    ? Date.now() + 3_600_000
                                    : val === "8h"
                                      ? Date.now() + 28_800_000
                                      : 0;
                                setNotifMutedUntil(until);
                                localStorage.setItem("pm_launcher_notif_muted_until", String(until));
                              }}
                              className="w-full rounded-xl border border-white/10 bg-[#080b11] px-3 py-2 text-xs text-white"
                            >
                              <option value="active">
                                {notifMutedUntil > Date.now() ? "Reactivar ahora" : "Activo"}
                              </option>
                              {notifMutedUntil > Date.now() && (
                                <option value="muted">Silenciado temporalmente</option>
                              )}
                              <option value="1h">Silenciar 1 hora</option>
                              <option value="8h">Silenciar 8 horas</option>
                            </select>
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {profileSection === "account" && (
                  <>
                    <div>
                      <h2 className="text-2xl font-extrabold tracking-tight text-white">
                        Cuenta y dispositivos
                      </h2>
                      <p className="mt-1 text-xs text-[#a3aebf]">
                        Tu cuenta de PelisMaratón, tu plan y este dispositivo.
                      </p>
                    </div>

                    {!user ? (
                      <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#111620]">
                        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-5">
                          <div>
                            <p className="text-sm font-bold text-white">Conecta tu cuenta</p>
                            <p className="mt-1 max-w-md text-xs text-[#a3aebf]">
                              Se abre un código corto en tu navegador. Apruébalo allí y el launcher iniciará sesión. Tu contraseña nunca pasa por esta aplicación.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setLoginOpen(true)}
                            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-slate-200"
                          >
                            <LogIn className="h-4 w-4" />
                            Conectar con PelisMaratón
                          </button>
                        </div>
                        <div className="px-5 py-4">
                          <p className="text-xs font-bold text-white">Web vinculada</p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#a3aebf]">
                            {getBaseUrl().replace(/^https?:\/\//, "")}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#111620]">
                          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                            <div className="flex items-center gap-3.5">
                              {user.avatar_url ? (
                                <img
                                  src={user.avatar_url}
                                  alt={user.name}
                                  className="h-11 w-11 rounded-full object-cover ring-1 ring-white/15"
                                />
                              ) : (
                                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-500/20 text-sm font-extrabold text-indigo-300 ring-1 ring-indigo-400/30">
                                  {user.name.slice(0, 1).toUpperCase()}
                                </div>
                              )}
                              <div>
                                <div className="flex items-center gap-2">
                                  <p className="text-sm font-bold text-white">{user.name}</p>
                                  <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold text-indigo-300">
                                    {user.membership.label}
                                  </span>
                                </div>
                                <p className="text-xs text-[#a3aebf]">{user.email}</p>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  invoke("open_external_target", {
                                    target: `${getBaseUrl()}/mi-cuenta/membresia`,
                                  })
                                }
                                className="rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/10"
                              >
                                Ver opciones
                              </button>
                              <button
                                type="button"
                                onClick={handleLogout}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
                              >
                                <LogOut className="h-3.5 w-3.5" />
                                Cerrar sesión
                              </button>
                            </div>
                          </div>

                          <div className="px-5 py-4">
                            <div className="grid gap-2 text-xs">
                              <div className="flex items-center justify-between py-1">
                                <span className="text-[#a3aebf]">Cuota de descargas</span>
                                <span className="font-semibold text-white tabular-nums">
                                  {user.quota.mode === "unlimited"
                                    ? "Ilimitadas"
                                    : `${user.quota.remaining} / ${user.quota.limit} hoy`}
                                </span>
                              </div>
                              <div className="flex items-center justify-between py-1">
                                <span className="text-[#a3aebf]">Biblioteca guardada</span>
                                <button
                                  type="button"
                                  onClick={() => navigate("library")}
                                  className="font-semibold text-indigo-300 hover:text-indigo-200 tabular-nums"
                                >
                                  {libraryItems.length} títulos ›
                                </button>
                              </div>
                              <div className="flex items-center justify-between py-1">
                                <span className="text-[#a3aebf]">Mis pedidos</span>
                                <button
                                  type="button"
                                  onClick={() => navigate("requests")}
                                  className="font-semibold text-indigo-300 hover:text-indigo-200 tabular-nums"
                                >
                                  {requests.length} pedidos ›
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-[#a3aebf]">Dispositivos</p>
                          <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#111620]">
                            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                              <div>
                                <p className="text-xs font-bold text-white">Este dispositivo</p>
                                <p className="mt-0.5 text-[11px] text-[#a3aebf]">
                                  {deviceHostName}
                                  {deviceSlots ? ` · ${deviceSlots.used} de ${deviceSlots.limit} dispositivos en uso` : ""}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  invoke("open_external_target", {
                                    target: `${getBaseUrl()}/mi-cuenta/dispositivos`,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                Gestionar dispositivos
                              </button>
                            </div>

                            {devicesList.map((dev) => (
                              <div
                                key={dev.id}
                                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                              >
                                <div className="flex items-center gap-3">
                                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300">
                                    <Monitor className="h-4 w-4" />
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <p className="text-xs font-bold text-white">{dev.device_name}</p>
                                      {dev.is_current && (
                                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                          Este PC
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[10px] text-[#a3aebf]">
                                      {dev.platform}
                                      {dev.app_version ? ` · v${dev.app_version}` : ""}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await api.revokeDevice(dev.id);
                                      setDevicesList((prev) => prev.filter((x) => x.id !== dev.id));
                                      if (dev.is_current) {
                                        handleLogout();
                                      } else {
                                        showToast(`Sesión cerrada en ${dev.device_name}`);
                                      }
                                    } catch (err) {
                                      showToast(err instanceof Error ? err.message : "No se pudo desvincular");
                                    }
                                  }}
                                  className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-1.5 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/20"
                                >
                                  Cerrar sesión
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </>
                )}

                {profileSection === "about" && (
                  <>
                    <div>
                      <h2 className="text-2xl font-extrabold tracking-tight text-white">Acerca de</h2>
                      <p className="mt-1 text-xs text-[#a3aebf]">
                        Información de versión y actualizaciones del PelisMaratón Launcher.
                      </p>
                    </div>

                    <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#111620]">
                      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                        <div>
                          <p className="text-sm font-bold text-white">PelisMaratón Launcher</p>
                          <p className="mt-0.5 text-xs text-[#a3aebf] tabular-nums">
                            Versión instalada: v0.1.0
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => runUpdateCheck(false)}
                          disabled={isCheckingUpdate}
                          className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-indigo-400 disabled:opacity-60"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${isCheckingUpdate ? "animate-spin" : ""}`} />
                          {isCheckingUpdate ? "Buscando..." : "Buscar actualizaciones"}
                        </button>
                      </div>

                      {latestLauncherVersion && (
                        <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-500/10 px-5 py-4">
                          <div>
                            <p className="text-xs font-bold text-emerald-300">
                              Nueva versión disponible: v{latestLauncherVersion.version}
                            </p>
                            {latestLauncherVersion.notes && (
                              <p className="text-[11px] text-emerald-200/80">
                                {latestLauncherVersion.notes}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              invoke("open_external_target", {
                                target: latestLauncherVersion.download_url,
                              })
                            }
                            className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-400"
                          >
                            Descargar actualización
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Pantalla completa de inicio de sesión estilo cinema */}
      {loginOpen && (
        <div className="fixed inset-0 z-50 grid bg-[#080b11] lg:grid-cols-[1.05fr_1fr]">
          {/* Mitad izquierda: Muro de pósteres + marca */}
          <div className="relative hidden overflow-hidden bg-[#06080d] lg:flex lg:flex-col lg:justify-end lg:p-10">
            <div className="pointer-events-none absolute -inset-10 grid -rotate-6 scale-110 grid-cols-4 gap-3.5 opacity-45">
              {[
                ...(homeData?.popular_movies ?? []),
                ...(homeData?.recent_movies ?? []),
                ...(homeData?.recent_series ?? []),
              ]
                .slice(0, 16)
                .map((posterItem, idx) => (
                  <div
                    key={`login-wall-${posterItem.type}-${posterItem.id}-${idx}`}
                    className="aspect-[2/3] overflow-hidden rounded-xl border border-white/10 bg-[#111620] shadow-2xl"
                  >
                    <img
                      src={posterItem.poster_url}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  </div>
                ))}
            </div>
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#080b11]/30 via-[#080b11]/75 to-[#080b11]" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080b11] via-[#080b11]/55 to-transparent" />

            <div className="relative z-10 max-w-md space-y-4">
              {homeData?.brand?.brand_mode === "image" && homeData.brand.logo_url ? (
                <img
                  src={homeData.brand.logo_url}
                  alt={homeData.brand.logo_alt || "PelisMaratón"}
                  className="h-11 max-w-[220px] object-contain"
                />
              ) : (
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-400/35">
                    <Film className="h-5 w-5" />
                  </div>
                  <span className="text-2xl font-extrabold tracking-tight text-white">
                    {homeData?.brand?.brand_text || "PELISMARATÓN"}
                  </span>
                </div>
              )}

              <h2 className="text-[26px] font-extrabold leading-[1.2] tracking-tight text-white">
                Todo el cine y series, en un solo lugar.
                <span className="block text-[#a3aebf]">
                  Descargas P2P rápidas y biblioteca sincronizada.
                </span>
              </h2>

              <p className="text-xs font-medium text-[#64748b]">
                {(homeData?.counts?.movies ?? 0) + (homeData?.counts?.series ?? 0)} títulos · Descargas integradas P2P · Notificaciones de estrenos
              </p>
            </div>
          </div>

          {/* Mitad derecha: Panel de vinculación */}
          <div className="relative flex flex-col justify-between bg-[#080b11] p-6">
            {/* Barra superior arrastrable */}
            <div
              data-tauri-drag-region
              className="flex items-center justify-between"
            >
              <button
                type="button"
                onClick={() => setLoginOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#a3aebf] transition hover:bg-white/[0.06] hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Atrás</span>
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => getCurrentWindow().minimize()}
                  className="rounded-lg p-1.5 text-[#a3aebf] transition hover:bg-white/10 hover:text-white"
                  title="Minimizar"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => getCurrentWindow().toggleMaximize()}
                  className="rounded-lg p-1.5 text-[#a3aebf] transition hover:bg-white/10 hover:text-white"
                  title="Maximizar"
                >
                  <Square className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setLoginOpen(false)}
                  className="rounded-lg p-1.5 text-[#a3aebf] transition hover:bg-rose-500/20 hover:text-rose-300"
                  title="Cerrar"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Tarjeta central */}
            <div className="mx-auto w-full max-w-[420px]">
              <form
                onSubmit={handleLogin}
                className="rounded-2xl border border-white/[0.09] bg-[#111620] p-7 shadow-[0_28px_72px_-16px_rgba(0,0,0,0.85)]"
              >
                <h3 className="text-[22px] font-extrabold leading-tight tracking-tight text-[#f3f4f8]">
                  {loginMode === "browser" ? "Inicia sesión con tu navegador" : "Iniciar sesión"}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#a3aebf]">
                  {loginMode === "browser" ? (
                    <>
                      Introduce este código en{" "}
                      <strong className="font-semibold text-[#f3f4f8]">
                        {getBaseUrl().replace(/^https?:\/\//, "")}/vincular
                      </strong>{" "}
                      para vincular este PC a tu cuenta.
                    </>
                  ) : (
                    "Sincroniza tu biblioteca, pedidos y descargas."
                  )}
                </p>

                {loginError && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <span>{loginError}</span>
                  </div>
                )}

                {loginMode === "browser" ? (
                  <div className="mt-5 space-y-4">
                    {deviceCodeData ? (
                      <>
                        <div className="flex items-center justify-between gap-1 font-mono text-lg font-extrabold text-white">
                          {deviceCodeData.user_code.replace("-", "").split("").map((ch, idx) => (
                            <span key={idx} className="contents">
                              {idx === 4 && <span className="px-0.5 text-[#64748b]">—</span>}
                              <span className="flex h-11 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#080b11] shadow-inner">
                                {ch}
                              </span>
                            </span>
                          ))}
                        </div>

                        <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full bg-indigo-500 transition-all duration-1000"
                            style={{ width: `${Math.min(100, Math.round((deviceSecondsLeft / 600) * 100))}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-[#a3aebf]">
                          <span className="inline-flex items-center gap-1.5 text-indigo-300">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Esperando a tu navegador
                          </span>
                          <span className="tabular-nums">
                            El código caduca en{" "}
                            <strong className="text-white">
                              {Math.floor(deviceSecondsLeft / 60)}:{String(deviceSecondsLeft % 60).padStart(2, "0")}
                            </strong>
                          </span>
                        </div>

                        <div className="grid grid-cols-[1.35fr_1fr] gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() => invoke("open_external_target", { target: deviceCodeData.verification_url })}
                            className="flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-3.5 py-2.5 text-left text-white shadow-[0_10px_28px_-6px_rgba(99,102,241,0.55)] transition hover:bg-indigo-400"
                          >
                            <ExternalLink className="h-4 w-4 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold leading-tight">Abrir navegador</div>
                              <div className="truncate text-[10px] opacity-80">
                                {getBaseUrl().replace(/^https?:\/\//, "")}/vincular
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await navigator.clipboard.writeText(deviceCodeData.user_code);
                              showToast("Código copiado al portapapeles");
                            }}
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#080b11] px-3 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.06]"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Copiar código
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-white/[0.08] bg-[#080b11] py-7">
                        <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
                        <p className="text-xs text-[#a3aebf]">Generando código de vinculación...</p>
                        {loginError && (
                          <button
                            type="button"
                            onClick={() => prepareBrowserDeviceCode(false)}
                            className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-400"
                          >
                            Reintentar
                          </button>
                        )}
                      </div>
                    )}

                    <div className="space-y-2 border-t border-white/[0.07] pt-4 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setLoginOpen(false)}
                        className="inline-flex items-center gap-1.5 font-semibold text-slate-200 transition hover:text-white"
                      >
                        <span>Explorar sin iniciar sesión</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <div className="flex items-center justify-between gap-2 text-[#64748b]">
                        <span className="inline-flex items-center gap-1.5">
                          <Lock className="h-3 w-3" />
                          Tu contraseña nunca pasa por esta aplicación.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setLoginError(null);
                            setLoginMode("password");
                          }}
                          className="shrink-0 font-semibold text-indigo-400 hover:text-indigo-300"
                        >
                          Usar correo
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 space-y-4">
                    <div>
                      <label className="mb-1.5 block text-[11px] font-semibold text-[#a3aebf]">
                        Correo electrónico
                      </label>
                      <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#080b11] px-3.5 py-2.5 transition focus-within:border-indigo-400/70 focus-within:ring-2 focus-within:ring-indigo-500/20">
                        <Mail className="h-4 w-4 shrink-0 text-[#a3aebf]" />
                        <input
                          type="email"
                          required
                          autoFocus
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="tu@correo.com"
                          className="w-full bg-transparent text-[13px] text-[#f3f4f8] placeholder-[#64748b] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-[11px] font-semibold text-[#a3aebf]">
                        Contraseña
                      </label>
                      <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#080b11] px-3.5 py-2.5 transition focus-within:border-indigo-400/70 focus-within:ring-2 focus-within:ring-indigo-500/20">
                        <Lock className="h-4 w-4 shrink-0 text-[#a3aebf]" />
                        <input
                          type={showLoginPass ? "text" : "password"}
                          required
                          value={loginPass}
                          onChange={(e) => setLoginPass(e.target.value)}
                          placeholder="••••••••"
                          className="w-full bg-transparent text-[13px] text-[#f3f4f8] placeholder-[#64748b] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPass((v) => !v)}
                          aria-label={showLoginPass ? "Ocultar contraseña" : "Mostrar contraseña"}
                          className="text-[#a3aebf] transition hover:text-white"
                        >
                          {showLoginPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoggingIn}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 py-2.5 text-[13px] font-bold text-white shadow-[0_10px_24px_-6px_rgba(99,102,241,0.55)] transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isLoggingIn ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Iniciando sesión...
                        </>
                      ) : (
                        <>
                          Entrar a PelisMaratón
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setLoginError(null);
                        setLoginMode("browser");
                      }}
                      className="w-full pt-1 text-center text-[11px] font-medium text-[#a3aebf] transition hover:text-white"
                    >
                      Volver a vincular con el navegador
                    </button>
                  </div>
                )}
              </form>
            </div>

            {/* Pie del panel */}
            <div className="mx-auto flex w-full max-w-[420px] items-center justify-between text-[11px] text-[#64748b]">
              <span className="inline-flex items-center gap-1.5">
                <Monitor className="h-3.5 w-3.5" />
                Aparece en tu navegador como <strong className="text-[#a3aebf]">{deviceHostName}</strong>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Modal Servidor */}
      {serverOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#111620] p-6">
            <h3 className="mb-3 text-sm font-bold text-white">Ajustes del Launcher</h3>
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              Servidor API
            </label>
            <input
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              className="mb-4 w-full rounded-xl border border-white/10 bg-[#080b11] px-3 py-2 text-xs text-white"
            />
            <div className="mb-4 space-y-3 rounded-xl border border-white/[0.08] bg-[#080b11] p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-white">Notificaciones de Windows</p>
                  <p className="text-[10px] text-slate-400">
                    Avisar al publicar nuevas películas o series
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={windowsNotifEnabled}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setWindowsNotifEnabled(next);
                    localStorage.setItem("pm_launcher_notif_enabled", next ? "1" : "0");
                  }}
                  className="h-4 w-4 accent-indigo-400"
                />
              </div>

              {windowsNotifEnabled && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="mb-1 block text-[10px] text-slate-400">Contenido</label>
                    <select
                      value={notifScope}
                      onChange={(e) => {
                        const val = e.target.value as "all" | "movie" | "series";
                        setNotifScope(val);
                        localStorage.setItem("pm_launcher_notif_scope", val);
                      }}
                      className="w-full rounded-lg border border-white/10 bg-[#111620] px-2 py-1.5 text-[11px] text-white"
                    >
                      <option value="all">Películas y Series</option>
                      <option value="movie">Solo Películas</option>
                      <option value="series">Solo Series</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] text-slate-400">Revisar cada</label>
                    <select
                      value={notifIntervalMin}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setNotifIntervalMin(val);
                        localStorage.setItem("pm_launcher_notif_interval", String(val));
                      }}
                      className="w-full rounded-lg border border-white/10 bg-[#111620] px-2 py-1.5 text-[11px] text-white"
                    >
                      <option value={2}>2 minutos</option>
                      <option value={5}>5 minutos</option>
                      <option value={15}>15 minutos</option>
                      <option value={30}>30 minutos</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] text-slate-400">Límite por lote</label>
                    <select
                      value={notifMaxBatch}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setNotifMaxBatch(val);
                        localStorage.setItem("pm_launcher_notif_max_batch", String(val));
                      }}
                      className="w-full rounded-lg border border-white/10 bg-[#111620] px-2 py-1.5 text-[11px] text-white"
                    >
                      <option value={1}>1 aviso resumen</option>
                      <option value={3}>Máx. 3 avisos</option>
                      <option value={5}>Máx. 5 avisos</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] text-slate-400">Silenciar</label>
                    <select
                      value={notifMutedUntil > Date.now() ? "muted" : "active"}
                      onChange={(e) => {
                        const val = e.target.value;
                        const until =
                          val === "1h"
                            ? Date.now() + 3_600_000
                            : val === "8h"
                              ? Date.now() + 28_800_000
                              : 0;
                        setNotifMutedUntil(until);
                        localStorage.setItem("pm_launcher_notif_muted_until", String(until));
                      }}
                      className="w-full rounded-lg border border-white/10 bg-[#111620] px-2 py-1.5 text-[11px] text-white"
                    >
                      <option value="active">
                        {notifMutedUntil > Date.now() ? "Reactivar ahora" : "Activo"}
                      </option>
                      {notifMutedUntil > Date.now() && (
                        <option value="muted">Silenciado temporalmente</option>
                      )}
                      <option value="1h">Silenciar 1 hora</option>
                      <option value="8h">Silenciar 8 horas</option>
                    </select>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={async () => {
                  const ok = await notifyWindows(
                    "PelisMaraton Launcher",
                    "Las notificaciones de Windows están activas."
                  );
                  showToast(
                    ok
                      ? "Notificación de prueba enviada a Windows"
                      : "Activa los permisos de notificación en Windows"
                  );
                }}
                className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/[0.08]"
              >
                Probar notificación de Windows
              </button>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setServerOpen(false)}
                className="rounded-lg px-3 py-1.5 text-xs text-slate-300 hover:bg-white/10"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  setBaseUrl(serverUrl);
                  setServerOpen(false);
                  fetchInitialData();
                }}
                className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-bold text-white"
              >
                Guardar y reconectar
              </button>
              <button
                type="button"
                onClick={() => runUpdateCheck(false)}
                disabled={isCheckingUpdate}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-indigo-400/30 bg-indigo-500/15 py-2 text-[11px] font-semibold text-indigo-200 transition hover:bg-indigo-500/25 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isCheckingUpdate ? "animate-spin" : ""}`} />
                {isCheckingUpdate ? "Buscando actualizaciones..." : "Buscar actualizaciones"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Banner de actualización disponible */}
      {pendingUpdate && (
        <div className="fixed bottom-5 right-5 z-[60] w-[340px] overflow-hidden rounded-2xl border border-indigo-400/40 bg-[#111620] shadow-[0_24px_60px_-12px_rgba(99,102,241,0.45),0_12px_32px_-8px_rgba(0,0,0,0.85)]">
          <div className="h-1 w-full bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-emerald-400" />
          <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-fuchsia-500/15 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-10 -left-10 h-32 w-32 rounded-full bg-indigo-500/20 blur-2xl" />

          <div className="relative p-4">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-lg shadow-indigo-500/35">
                  <Sparkles className="h-4.5 w-4.5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-[13px] font-extrabold tracking-tight text-white">
                      Nueva actualización
                    </p>
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                      v{pendingUpdate.version}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#a3aebf]">
                    Lista para instalar en 1 clic
                  </p>
                </div>
              </div>
              {!isInstallingUpdate && (
                <button
                  type="button"
                  onClick={() => setPendingUpdate(null)}
                  className="rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {pendingUpdate.body && (
              <div className="mt-3 whitespace-pre-line rounded-xl border border-indigo-400/15 bg-[#080b11]/90 px-3 py-2.5 text-[11px] leading-relaxed text-slate-200">
                {pendingUpdate.body}
              </div>
            )}

            {isInstallingUpdate && updateProgressPct !== null && (
              <div className="mt-3">
                <div className="mb-1.5 flex justify-between text-[10px] font-semibold text-emerald-300 tabular-nums">
                  <span>
                    {updateProgressPct >= 100
                      ? "Ejecutando instalador..."
                      : "Descargando actualización..."}
                  </span>
                  <span>{updateProgressPct}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-emerald-400 transition-all duration-200"
                    style={{ width: `${updateProgressPct}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={installPendingUpdate}
              disabled={isInstallingUpdate}
              className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-indigo-500/35 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
            >
              {isInstallingUpdate ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Instalando actualización...
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  Actualizar y reiniciar
                </>
              )}
            </button>
          </div>
        </div>
      )}

      <CommandSearchModal
        open={commandSearchOpen}
        onClose={() => setCommandSearchOpen(false)}
        onSelect={(item) => openMedia(item)}
        getQualityClasses={getQualityBadgeClasses}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-indigo-400/30 bg-[#141b29] px-4 py-2.5 text-xs font-semibold text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

function ToggleSwitch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
        checked ? "bg-indigo-500" : "bg-white/15"
      }`}
    >
      <span
        className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-5.5" : "translate-x-1"
        }`}
      />
    </button>
  );
}

function SidebarLink({
  icon,
  label,
  active,
  badge,
  badgeLive,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  badge?: string;
  badgeLive?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`group relative flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-[12.5px] font-semibold transition-all duration-150 ${
        active
          ? "border-indigo-400/25 bg-indigo-500/12 text-[#f3f4f8] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
          : "border-transparent text-[#a3aebf] hover:bg-white/[0.04] hover:text-[#f3f4f8]"
      }`}
    >
      {active && (
        <span className="absolute left-0 top-1/2 h-4 w-1 -translate-y-1/2 rounded-r-full bg-indigo-400" />
      )}
      <span className="flex items-center gap-3">
        <span
          className={`transition-colors ${
            active ? "text-indigo-400" : "text-[#a3aebf] group-hover:text-[#f3f4f8]"
          }`}
        >
          {icon}
        </span>
        <span>{label}</span>
      </span>
      {badge && (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
            badgeLive
              ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30"
              : "bg-indigo-500/20 text-indigo-300"
          }`}
        >
          {badgeLive && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />}
          {badge}
        </span>
      )}
    </button>
  );
}

function PosterRow({
  title,
  subtitle,
  items,
  onSelect,
  onViewAll,
}: {
  title: string;
  subtitle: string;
  items: MediaCard[];
  onSelect: (item: MediaCard) => void;
  onViewAll: () => void;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  return (
    <section>
      <div className="mb-3 flex items-end justify-between">
        <div>
          <h2 className="text-base font-bold text-white">{title}</h2>
          <p className="text-xs text-slate-400">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onViewAll}
            className="text-xs font-semibold text-slate-300 hover:text-white"
          >
            Ver todo ›
          </button>
          <button
            onClick={() => scrollerRef.current?.scrollBy({ left: -420, behavior: "smooth" })}
            className="rounded-lg bg-white/[0.06] p-1 text-slate-300 hover:bg-white/10"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            onClick={() => scrollerRef.current?.scrollBy({ left: 420, behavior: "smooth" })}
            className="rounded-lg bg-white/[0.06] p-1 text-slate-300 hover:bg-white/10"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div ref={scrollerRef} className="flex gap-3.5 overflow-x-auto pb-2">
        {items.map((item) => (
          <div key={`${item.type}-${item.id}`} className="w-[152px] shrink-0">
            <PosterCard item={item} onSelect={onSelect} />
          </div>
        ))}
      </div>
    </section>
  );
}

function PosterCard({
  item,
  onSelect,
}: {
  item: MediaCard;
  onSelect: (item: MediaCard) => void;
}) {
  return (
    <button
      onClick={() => onSelect(item)}
      className="group w-full text-left focus:outline-none"
    >
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-white/[0.08] bg-[#111620]">
        <img
          src={item.poster_url}
          alt={item.title}
          loading="lazy"
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />
        <div className="absolute inset-x-0 top-0 flex justify-between gap-1.5 p-2">
          <div className="flex flex-wrap items-center gap-1">
            {item.quality && (
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-bold backdrop-blur ${getQualityBadgeClasses(item.quality, item.quality_color)}`}
              >
                {item.quality}
              </span>
            )}
            {item.is_hot && (
              <span className="inline-flex items-center gap-0.5 rounded border border-rose-400/50 bg-gradient-to-r from-rose-600/95 to-amber-500/95 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white shadow-sm backdrop-blur">
                <Flame className="h-2.5 w-2.5" />
                HOT
              </span>
            )}
          </div>
          {item.type === "series" && (
            <span className="rounded bg-black/75 p-1 text-slate-200">
              <Tv className="h-3 w-3" />
            </span>
          )}
        </div>
        {item.languages && item.languages.length > 0 && (
          <div className="absolute inset-x-0 bottom-0 flex flex-wrap gap-1 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-2 pt-5">
            {item.languages.map((lang) => (
              <span
                key={lang.code}
                className="inline-flex items-center gap-1 rounded bg-black/80 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-100 backdrop-blur"
                title={lang.name}
              >
                <LanguageFlag code={lang.code} fallback={lang.flag} />
                <span>{lang.code.toUpperCase()}</span>
              </span>
            ))}
          </div>
        )}
      </div>
      <p className="mt-2 truncate text-xs font-semibold text-slate-100 group-hover:text-indigo-300">
        {item.title}
      </p>
      <p className="text-[11px] text-slate-400">
        {item.year ?? ""} {item.size ? `· ${item.size}` : ""}
      </p>
    </button>
  );
}

function LanguageFlag({ code, fallback }: { code: string; fallback?: string }) {
  const c = code.toLowerCase();
  if (c === "lat") {
    return (
      <svg viewBox="0 0 18 12" className="h-2.5 w-3.5 shrink-0 rounded-[2px]" aria-hidden="true">
        <rect width="6" height="12" x="0" fill="#006847" />
        <rect width="6" height="12" x="6" fill="#ffffff" />
        <rect width="6" height="12" x="12" fill="#ce1126" />
        <circle cx="9" cy="6" r="1.3" fill="#8b5a2b" />
      </svg>
    );
  }
  if (c === "cas") {
    return (
      <svg viewBox="0 0 18 12" className="h-2.5 w-3.5 shrink-0 rounded-[2px]" aria-hidden="true">
        <rect width="18" height="3" y="0" fill="#aa151b" />
        <rect width="18" height="6" y="3" fill="#f1bf00" />
        <rect width="18" height="3" y="9" fill="#aa151b" />
      </svg>
    );
  }
  if (c === "eng") {
    return (
      <svg viewBox="0 0 18 12" className="h-2.5 w-3.5 shrink-0 rounded-[2px]" aria-hidden="true">
        <rect width="18" height="12" fill="#b22234" />
        <rect width="18" height="1.7" y="1.7" fill="#ffffff" />
        <rect width="18" height="1.7" y="5.1" fill="#ffffff" />
        <rect width="18" height="1.7" y="8.5" fill="#ffffff" />
        <rect width="8" height="6.8" fill="#3c3b6e" />
      </svg>
    );
  }
  return fallback ? <span>{fallback}</span> : null;
}

function formatAudioLabel(code: string): string {
  switch (code.toLowerCase()) {
    case "lat":
      return "Español Latino";
    case "cas":
      return "Castellano";
    case "eng":
      return "Inglés";
    default:
      return code.toUpperCase();
  }
}

function MediaDetailView({
  detail,
  user,
  activeVideoUrl,
  sidebarItems,
  isSaved,
  onToggleFavorite,
  onShuffleSidebar,
  onSelectMedia,
  onSelectVideo,
  onDownload,
  startingTorrentId,
  startedTorrentId,
  preferredLanguage,
  onOpenLogin,
}: {
  detail: { type: "movie" | "series"; data: MovieDetail | SeriesDetail };
  user: UserProfile | null;
  activeVideoUrl: string | null;
  sidebarItems: MediaCard[];
  isSaved: boolean;
  onToggleFavorite: () => void;
  onShuffleSidebar: () => void;
  onSelectMedia: (item: Pick<MediaCard, "type" | "slug">) => void;
  onSelectVideo: (url: string | null) => void;
  onDownload: (media: Pick<MediaCard, "title" | "poster_url">, torrent: TorrentItem) => void;
  startingTorrentId: number | null;
  startedTorrentId: number | null;
  preferredLanguage: string;
  onOpenLogin: () => void;
}) {
  const [tab, setTab] = useState<"resumen" | "enlaces" | "player" | "reparto">("resumen");
  const [selectedLang, setSelectedLang] = useState<string>("all");
  const media = detail.data;
  const isMovie = detail.type === "movie";
  const movie = isMovie ? (media as MovieDetail) : null;
  const series = !isMovie ? (media as SeriesDetail) : null;

  const availableAudioCodes = useMemo(() => {
    const codes = new Set<string>();
    if (movie) {
      for (const t of movie.torrents) {
        for (const c of t.audio_languages || []) {
          codes.add(c.toLowerCase());
        }
      }
    } else if (series) {
      for (const s of series.seasons) {
        for (const t of s.torrents || []) {
          for (const c of t.audio_languages || []) {
            codes.add(c.toLowerCase());
          }
        }
        for (const ep of s.episodes || []) {
          for (const t of ep.torrents || []) {
            for (const c of t.audio_languages || []) {
              codes.add(c.toLowerCase());
            }
          }
        }
      }
    }
    return Array.from(codes);
  }, [movie, series]);

  useEffect(() => {
    const pref = preferredLanguage.toLowerCase();
    if (pref && availableAudioCodes.includes(pref)) {
      setSelectedLang(pref);
    } else {
      setSelectedLang("all");
    }
  }, [media.id, preferredLanguage, availableAudioCodes]);

  const filteredMovieTorrents = useMemo(() => {
    if (!movie) return [];
    if (selectedLang === "all") return movie.torrents;
    return movie.torrents.filter((t) =>
      (t.audio_languages || []).some((c) => c.toLowerCase() === selectedLang)
    );
  }, [movie, selectedLang]);

  const primaryTorrent =
    (movie ? (filteredMovieTorrents[0] ?? movie.torrents[0]) : null) ??
    series?.seasons[0]?.torrents[0] ??
    series?.seasons[0]?.episodes[0]?.torrents[0] ??
    null;
  const videoCount = (movie?.videos?.length ?? 0) + (media.trailer_youtube_id ? 1 : 0);
  const linksCount = movie
    ? movie.torrents.length
    : (series?.seasons.reduce((acc, s) => acc + s.torrents.length + s.episodes.reduce((a, e) => a + e.torrents.length, 0), 0) ?? 0);

  return (
    <div className="space-y-6">
      {/* Hero cinematográfico full-bleed estilo launcher */}
      <section className="relative -mx-6 -mt-4 overflow-hidden border-b border-white/[0.06] bg-[#080b11] px-6 pb-6 pt-8">
        <img
          src={media.backdrop_url || media.poster_url}
          alt=""
          className="absolute inset-0 h-full w-full object-cover object-center opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#080b11] via-[#080b11]/70 to-[#080b11]/40" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#080b11]/95 via-[#080b11]/55 to-transparent" />

        <div className="relative z-10 space-y-6">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {media.title}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span>{media.genres.map((g) => g.name).join(" · ") || (isMovie ? "Película" : "Serie")}</span>
              {media.year && <span>· {media.year}</span>}
              {media.duration_minutes && <span>· {media.duration_minutes} min</span>}
              {series?.number_of_seasons && (
                <span>· {series.number_of_seasons} temporadas</span>
              )}
              {primaryTorrent?.is_verified && (
                <span className="rounded-md border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  Verificado
                </span>
              )}
              {media.languages.slice(0, 3).map((l) => (
                <span
                  key={l.code}
                  className="rounded-md border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-slate-200"
                >
                  {l.flag} {l.code.toUpperCase()}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            {/* CTA principal + acciones rápidas */}
            <div className="flex flex-wrap items-center gap-2.5">
              {primaryTorrent ? (
                <button
                  onClick={() => onDownload(media, primaryTorrent)}
                  disabled={startingTorrentId === primaryTorrent.id}
                  className={`group inline-flex items-center gap-3 rounded-xl px-5 py-2.5 text-left text-white shadow-lg transition-all duration-200 active:scale-[0.97] ${
                    startedTorrentId === primaryTorrent.id
                      ? "bg-emerald-500 shadow-emerald-500/30 ring-2 ring-emerald-400/40"
                      : startingTorrentId === primaryTorrent.id
                        ? "cursor-wait bg-indigo-500/80 shadow-indigo-500/20"
                        : "bg-indigo-500 shadow-indigo-500/25 hover:bg-indigo-400"
                  }`}
                >
                  {startingTorrentId === primaryTorrent.id ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  ) : startedTorrentId === primaryTorrent.id ? (
                    <Check className="h-4 w-4 shrink-0 animate-bounce" />
                  ) : (
                    <Download className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-y-0.5" />
                  )}
                  <div>
                    <div className="text-xs font-extrabold leading-tight">
                      {startingTorrentId === primaryTorrent.id
                        ? "Iniciando descarga..."
                        : startedTorrentId === primaryTorrent.id
                          ? "¡Descarga iniciada!"
                          : `Descargar${selectedLang !== "all" ? ` (${selectedLang.toUpperCase()})` : ""}`}
                    </div>
                    <div className="text-[10px] font-semibold opacity-80">
                      {primaryTorrent.quality}
                      {primaryTorrent.file_size ? ` · ${primaryTorrent.file_size}` : ""}
                      {primaryTorrent.audio_languages?.length
                        ? ` · ${primaryTorrent.audio_languages.map((c) => c.toUpperCase()).join("/")}`
                        : ""}
                    </div>
                  </div>
                </button>
              ) : (
                <button
                  onClick={() => setTab("enlaces")}
                  className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/15"
                >
                  Ver opciones
                </button>
              )}

              {isMovie && availableAudioCodes.length > 1 && (
                <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#080b11]/70 p-1">
                  <button
                    type="button"
                    onClick={() => setSelectedLang("all")}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                      selectedLang === "all"
                        ? "bg-indigo-500 text-white"
                        : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    Todos
                  </button>
                  {availableAudioCodes.map((code) => (
                    <button
                      key={`hero-lang-${code}`}
                      type="button"
                      onClick={() => setSelectedLang(code)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                        selectedLang === code
                          ? "bg-indigo-500 text-white"
                          : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                      }`}
                    >
                      <LanguageFlag code={code} />
                      <span>{code.toUpperCase()}</span>
                    </button>
                  ))}
                </div>
              )}

              <button
                onClick={onToggleFavorite}
                title={isSaved ? "Quitar de biblioteca" : "Guardar en biblioteca"}
                className={`rounded-xl border p-3 transition ${
                  isSaved
                    ? "border-rose-400/50 bg-rose-500/20 text-rose-300"
                    : "border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/15"
                }`}
              >
                <Heart className={`h-4 w-4 ${isSaved ? "fill-current" : ""}`} />
              </button>

              {media.trailer_youtube_id && (
                <button
                  onClick={() => {
                    onSelectVideo(`https://www.youtube.com/embed/${media.trailer_youtube_id}?autoplay=1`);
                    setTab("player");
                  }}
                  title="Ver tráiler"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2.5 text-xs font-semibold text-slate-100 hover:bg-white/15"
                >
                  <Play className="h-4 w-4 text-indigo-400" />
                  <span>Tráiler</span>
                </button>
              )}
            </div>

            {/* Franja de métricas clave (estilo tabular) */}
            <div className="grid grid-cols-3 gap-x-6 gap-y-3 sm:grid-cols-6">
              <div>
                <p className="text-[10px] font-medium text-slate-400">Calidad</p>
                <p className="mt-0.5 text-sm font-bold text-white tabular-nums">
                  {primaryTorrent?.quality || media.quality || "HD"}
                </p>
                <p className="text-[10px] text-slate-400">{primaryTorrent?.codec || "Estándar"}</p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-slate-400">Tamaño</p>
                <p className="mt-0.5 text-sm font-bold text-white tabular-nums">
                  {primaryTorrent?.file_size || media.size || "N/D"}
                </p>
                <p className="text-[10px] text-slate-400">
                  {primaryTorrent?.has_magnet ? "P2P Magnet" : ".torrent"}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-slate-400">Tu cuenta</p>
                <p
                  className={`mt-0.5 text-sm font-bold ${
                    user?.quota.mode === "unlimited"
                      ? "text-emerald-400"
                      : user
                        ? "text-indigo-300"
                        : "text-amber-300"
                  }`}
                >
                  {user
                    ? user.quota.mode === "unlimited"
                      ? "✓ Ilimitada"
                      : `${user.quota.remaining}/${user.quota.limit} hoy`
                    : "Invitado"}
                </p>
                <p className="text-[10px] text-slate-400">
                  {user ? user.membership.label : "Inicia sesión"}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-slate-400">Seeders</p>
                <p className="mt-0.5 text-sm font-bold text-emerald-400 tabular-nums">
                  {primaryTorrent ? primaryTorrent.seeders_count : 0}
                </p>
                <p className="text-[10px] text-slate-400">Activos</p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-slate-400">Valoración</p>
                <p className="mt-0.5 text-sm font-bold text-white tabular-nums">
                  {media.rating ? `${media.rating}` : "N/D"}
                </p>
                <p className="text-[10px] text-amber-300">IMDb / TMDb</p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-slate-400">Enlaces</p>
                <p className="mt-0.5 text-sm font-bold text-white tabular-nums">{linksCount}</p>
                <p className="text-[10px] text-slate-400">Disponibles</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Subnavegación por pestañas */}
      <div className="flex items-center gap-6 border-b border-white/[0.07] text-xs font-semibold">
        {(
          [
            ["resumen", "Resumen"],
            ["enlaces", `Enlaces y archivos (${linksCount})`],
            ...(videoCount > 0 ? [["player", `Multimedia (${videoCount})`]] : []),
            ...(movie?.cast?.length ? [["reparto", `Reparto (${movie.cast.length})`]] : []),
          ] as [typeof tab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`relative pb-3 transition ${
              tab === key ? "text-white" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {label}
            {tab === key && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-indigo-500" />
            )}
          </button>
        ))}
      </div>

      {/* Cuerpo en 2 columnas: Contenido principal + Ficha técnica / Descubrir */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-6">
          {tab === "resumen" && (
            <>
              <p className="max-w-3xl text-sm leading-relaxed text-slate-200">
                {media.synopsis || "Sin sinopsis disponible."}
              </p>

              {/* Galería visual: Backdrop grande + Póster */}
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
                <div className="relative aspect-video overflow-hidden rounded-xl border border-white/[0.08] bg-[#111620]">
                  <img
                    src={media.backdrop_url || media.poster_url}
                    alt={media.title}
                    className="h-full w-full object-cover"
                  />
                  {media.trailer_youtube_id && (
                    <button
                      onClick={() => {
                        onSelectVideo(`https://www.youtube.com/embed/${media.trailer_youtube_id}?autoplay=1`);
                        setTab("player");
                      }}
                      className="absolute inset-0 flex items-center justify-center bg-black/25 transition hover:bg-black/40"
                    >
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-500 text-white shadow-xl">
                        <Play className="ml-0.5 h-5 w-5 fill-current" />
                      </span>
                    </button>
                  )}
                </div>
                <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#111620]">
                  <img
                    src={media.poster_url}
                    alt={media.title}
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>

              {media.editorial_content && (
                <section className="rounded-2xl border border-white/[0.06] bg-[#111620] p-5">
                  <div
                    className="prose prose-invert prose-sm max-w-none text-xs leading-relaxed text-slate-300 [&_h3]:mt-2 [&_h3]:text-sm [&_h3]:font-bold [&_h3]:text-white [&_ul]:list-disc [&_ul]:pl-5"
                    dangerouslySetInnerHTML={{ __html: media.editorial_content }}
                  />
                </section>
              )}
            </>
          )}

          {(tab === "enlaces" || tab === "resumen") && movie && (
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">
                  Versiones y archivos ({filteredMovieTorrents.length}
                  {selectedLang !== "all" ? ` de ${movie.torrents.length}` : ""})
                </h2>
                {availableAudioCodes.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedLang("all")}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                        selectedLang === "all"
                          ? "border-indigo-400/60 bg-indigo-500/20 text-indigo-200"
                          : "border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"
                      }`}
                    >
                      Todos
                    </button>
                    {availableAudioCodes.map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setSelectedLang(code)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                          selectedLang === code
                            ? "border-indigo-400/60 bg-indigo-500/20 text-indigo-200"
                            : "border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"
                        }`}
                      >
                        <LanguageFlag code={code} />
                        <span>{formatAudioLabel(code)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {filteredMovieTorrents.length === 0 ? (
                <p className="text-xs text-slate-400">No hay enlaces torrent disponibles para este idioma.</p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {filteredMovieTorrents.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#111620] p-4"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded border px-2 py-0.5 text-xs font-extrabold ${getQualityBadgeClasses(t.quality, t.quality_color)}`}
                          >
                            {t.quality}
                          </span>
                          <span className="rounded bg-indigo-400/15 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                            {t.has_magnet && t.has_file
                              ? "Magnet + .torrent"
                              : t.has_magnet
                                ? "Magnet P2P"
                                : "Archivo .torrent"}
                          </span>
                          {t.audio_languages.map((code) => (
                            <span
                              key={code}
                              className="inline-flex items-center gap-1.5 rounded border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-slate-100"
                            >
                              <LanguageFlag code={code} />
                              <span>{formatAudioLabel(code)}</span>
                            </span>
                          ))}
                        </div>
                        <p className="mt-1.5 text-[11px] text-slate-300">
                          {t.file_size || "N/D"} · {t.codec || "Estándar"}
                        </p>
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          Seeders: <span className="text-emerald-400">{t.seeders_count}</span>
                          {t.subtitles.length > 0 ? ` · Sub: ${t.subtitles.join(", ")}` : ""}
                        </p>
                      </div>
                      <button
                        onClick={() => onDownload(media, t)}
                        disabled={startingTorrentId === t.id}
                        className={`group inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition-all duration-200 active:scale-[0.96] ${
                          startedTorrentId === t.id
                            ? "bg-emerald-500 shadow-lg shadow-emerald-500/25"
                            : startingTorrentId === t.id
                              ? "cursor-wait bg-indigo-500/80"
                              : "bg-indigo-500 hover:bg-indigo-400"
                        }`}
                      >
                        {startingTorrentId === t.id ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Iniciando...</span>
                          </>
                        ) : startedTorrentId === t.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 animate-bounce" />
                            <span>¡Descargando!</span>
                          </>
                        ) : (
                          <>
                            <Download className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-y-0.5" />
                            <span>Descargar</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {(tab === "enlaces" || tab === "resumen") && series && (
            <section className="space-y-4">
              {series.seasons.map((season) => (
                <div key={season.id} className="rounded-2xl border border-white/[0.06] bg-[#111620] p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {(season.poster_url || media.poster_url) && (
                        <img
                          src={season.poster_url || media.poster_url}
                          alt={season.name}
                          className="h-12 w-8 rounded-md border border-white/10 object-cover"
                        />
                      )}
                      <div>
                        <h3 className="text-sm font-bold text-white">{season.name}</h3>
                        <p className="text-[11px] text-slate-400">
                          {season.episodes.length}{" "}
                          {season.episodes.length === 1 ? "episodio" : "episodios"}
                        </p>
                      </div>
                    </div>
                    {season.torrents.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {season.torrents.map((t) => (
                          <button
                            key={t.id}
                            onClick={() => onDownload(media, t)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-400"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Pack {t.quality} {t.file_size ? `· ${t.file_size}` : ""}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="space-y-2.5">
                    {season.episodes.map((ep) => {
                      const thumb = ep.still_url || season.poster_url || media.poster_url;
                      return (
                        <div
                          key={ep.id}
                          className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.05] bg-white/[0.03] p-2.5 sm:flex-row sm:items-center"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {thumb && (
                              <img
                                src={thumb}
                                alt={ep.title}
                                loading="lazy"
                                className="h-14 w-24 shrink-0 rounded-lg border border-white/10 object-cover"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-white">
                                {ep.episode_number}. {ep.title}
                              </p>
                              {ep.overview && (
                                <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-400">
                                  {ep.overview}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-wrap gap-1.5">
                            {ep.torrents.map((t) => (
                              <button
                                key={t.id}
                                onClick={() => onDownload(media, t)}
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition hover:brightness-110 ${getQualityBadgeClasses(
                                  t.quality,
                                  t.quality_color
                                )}`}
                              >
                                <Download className="h-3 w-3" />
                                {t.quality}
                                {t.file_size ? ` · ${t.file_size}` : ""}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </section>
          )}

          {tab === "player" && (
            <section className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {media.trailer_youtube_id && (
                  <button
                    onClick={() =>
                      onSelectVideo(`https://www.youtube.com/embed/${media.trailer_youtube_id}?autoplay=1`)
                    }
                    className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15"
                  >
                    Tráiler oficial
                  </button>
                )}
                {movie?.videos?.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => onSelectVideo(v.embed_url)}
                    className="rounded-lg bg-indigo-400/20 px-3 py-1.5 text-xs font-semibold text-indigo-300 hover:bg-indigo-400/30"
                  >
                    {v.server_name} · {v.language} · {v.quality}
                  </button>
                ))}
              </div>
              {activeVideoUrl && (
                <div className="overflow-hidden rounded-2xl border border-white/10 bg-black">
                  <iframe src={activeVideoUrl} className="h-[440px] w-full" allowFullScreen />
                </div>
              )}
            </section>
          )}

          {tab === "reparto" && movie?.cast && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {movie.cast.map((actor, idx) => (
                <div
                  key={`${actor.name}-${idx}`}
                  className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-[#111620] p-2.5"
                >
                  {actor.photo_url ? (
                    <img
                      src={actor.photo_url}
                      alt={actor.name}
                      className="h-10 w-10 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-bold text-slate-300">
                      {actor.name.slice(0, 1)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">{actor.name}</p>
                    {actor.character && (
                      <p className="truncate text-[10px] text-slate-400">{actor.character}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sidebar derecho: Estado de descarga + Descubre más aleatorio */}
        <aside className="space-y-4">
          <div className="rounded-2xl border border-white/[0.07] bg-[#101520] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-bold text-white">Estado de descarga</h2>
              <span className="text-[11px] text-slate-400">
                {user ? user.membership.label : "Sin sesión"}
              </span>
            </div>

            <div
              className={`mb-4 flex items-center gap-3 rounded-xl border p-3 ${
                user
                  ? "border-emerald-500/25 bg-emerald-500/10"
                  : "border-amber-500/25 bg-amber-500/10"
              }`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  user ? "bg-emerald-500 text-white" : "bg-amber-400 text-white"
                }`}
              >
                {user ? "✓" : "!"}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white">
                  {user
                    ? user.quota.allowed
                      ? "Listo para descargar"
                      : "Límite diario alcanzado"
                    : "Inicia sesión para descargar"}
                </p>
                <p className="text-[10px] text-slate-300">
                  {user
                    ? user.quota.mode === "unlimited"
                      ? "Descargas ilimitadas activas"
                      : `${user.quota.remaining} de ${user.quota.limit} descargas hoy`
                    : "Cuenta gratis: 5 descargas diarias"}
                </p>
              </div>
            </div>

            {!user && (
              <button
                onClick={onOpenLogin}
                className="mb-4 w-full rounded-xl bg-indigo-500 py-2 text-xs font-bold text-white hover:bg-indigo-400"
              >
                Iniciar sesión ahora
              </button>
            )}

            <dl className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Formato</dt>
                <dd className="font-semibold text-white">{primaryTorrent?.quality || media.quality || "HD"}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Peso</dt>
                <dd className="font-semibold text-white tabular-nums">{primaryTorrent?.file_size || media.size || "N/D"}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Audio</dt>
                <dd className="font-semibold text-white">
                  {primaryTorrent?.audio_languages.length
                    ? primaryTorrent.audio_languages.map((c) => c.toUpperCase()).join(", ")
                    : "N/D"}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Tipo</dt>
                <dd className="font-semibold text-emerald-400">
                  {primaryTorrent?.has_magnet ? "Magnet P2P" : ".torrent"}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-white/[0.07] bg-[#101520] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Descubre más
              </h2>
              <button
                onClick={onShuffleSidebar}
                title="Mezclar recomendaciones"
                className="inline-flex items-center gap-1 rounded-lg bg-white/[0.06] px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <Shuffle className="h-3 w-3" />
                Mezclar
              </button>
            </div>
            <div className="space-y-2">
              {sidebarItems.slice(0, 6).map((item) => (
                <button
                  key={`side-${item.type}-${item.id}`}
                  onClick={() => onSelectMedia(item)}
                  className="group flex w-full items-center gap-3 rounded-xl bg-white/[0.02] p-2 text-left transition hover:bg-white/[0.07]"
                >
                  <img
                    src={item.poster_url}
                    alt={item.title}
                    loading="lazy"
                    className="h-14 w-10 shrink-0 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-100 group-hover:text-indigo-300">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      {item.type === "movie" ? "Película" : "Serie"}
                      {item.year ? ` · ${item.year}` : ""}
                    </p>
                    <div className="mt-1 flex items-center gap-1.5 text-[10px]">
                      {item.quality && (
                        <span
                          className={`rounded border px-1.5 py-0.5 font-semibold ${getQualityBadgeClasses(item.quality, item.quality_color)}`}
                        >
                          {item.quality}
                        </span>
                      )}
                      {item.rating && <span className="text-amber-300">★ {item.rating}</span>}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function EmptyState({
  icon,
  text,
  actionLabel,
  onAction,
}: {
  icon: React.ReactNode;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-10 text-center">
      <div className="mb-3">{icon}</div>
      <p className="text-xs text-slate-300">{text}</p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="mt-4 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-400"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
