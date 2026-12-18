import { useEffect, useRef, useState } from "react";
import { Film, Search, Tv, X } from "lucide-react";
import { api } from "../api";
import type { MediaCard } from "../types";

interface CommandSearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (item: MediaCard) => void;
  getQualityClasses: (quality?: string | null, qualityColor?: string | null) => string;
}

export function CommandSearchModal({
  open,
  onClose,
  onSelect,
  getQualityClasses,
}: CommandSearchModalProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MediaCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setResults([]);
    setActiveIdx(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const timer = window.setTimeout(() => {
      api
        .catalog({ q: trimmed, limit: "8" })
        .then((res) => {
          setResults(res.items.slice(0, 8));
          setActiveIdx(0);
        })
        .catch(() => setResults([]))
        .finally(() => setLoading(false));
    }, 240);

    return () => window.clearTimeout(timer);
  }, [open, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-20 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/15 bg-[#101521] shadow-2xl">
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-indigo-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                onClose();
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIdx((prev) => (results.length ? (prev + 1) % results.length : 0));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIdx((prev) =>
                  results.length ? (prev - 1 + results.length) % results.length : 0
                );
              } else if (e.key === "Enter" && results[activeIdx]) {
                e.preventDefault();
                onSelect(results[activeIdx]);
                onClose();
              }
            }}
            placeholder="Busca películas o series al instante..."
            className="w-full bg-transparent text-sm text-white placeholder-slate-400 focus:outline-none"
          />
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            title="Cerrar (Esc)"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto">
          {query.trim().length < 2 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-400">
              Escribe al menos 2 letras para buscar en todo el catálogo. Usa ↑ ↓ y Enter.
            </div>
          ) : loading ? (
            <div className="px-4 py-8 text-center text-xs text-slate-400">Buscando...</div>
          ) : results.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-400">
              No encontramos resultados para «{query.trim()}».
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {results.map((item, idx) => (
                <button
                  key={`${item.type}:${item.id}`}
                  onClick={() => {
                    onSelect(item);
                    onClose();
                  }}
                  onMouseEnter={() => setActiveIdx(idx)}
                  className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition ${
                    idx === activeIdx ? "bg-indigo-500/15" : "hover:bg-white/[0.04]"
                  }`}
                >
                  <img
                    src={item.poster_url}
                    alt={item.title}
                    className="h-14 w-10 shrink-0 rounded-md border border-white/10 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{item.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        {item.type === "series" ? (
                          <Tv className="h-3 w-3 text-indigo-400" />
                        ) : (
                          <Film className="h-3 w-3 text-indigo-400" />
                        )}
                        {item.type === "series" ? "Serie" : "Película"}
                      </span>
                      {item.year && <span>· {item.year}</span>}
                      {item.quality && (
                        <span
                          className={`rounded border px-1.5 py-0.2 text-[10px] font-bold ${getQualityClasses(
                            item.quality,
                            item.quality_color
                          )}`}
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
          )}
        </div>
      </div>
    </div>
  );
}
