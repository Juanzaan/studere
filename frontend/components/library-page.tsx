"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { useFadeInStagger } from "@/src/shared/hooks/useAnimations";
import { getSessions, patchSession, SESSIONS_UPDATED_EVENT } from "@/lib/storage";
import { SessionRecordsTable } from "@/components/session-records-table";

/**
 * Library page — browse, search, and filter all study sessions.
 *
 * Features:
 * - 3 filter modes: Recientes (all), Destacadas (starred), Esta semana
 * - Text search across title, course, file name, and summary
 * - Real-time sync with {@link SESSIONS_UPDATED_EVENT}
 * - Stagger entry animations for header, filters, and search input
 */

type LibraryFilter = "all" | "starred" | "week";

/** Filter buttons for the library page. */
const LIB_FILTERS: { key: LibraryFilter; label: string }[] = [
  { key: "all", label: "Recientes" },
  { key: "starred", label: "Destacadas" },
  { key: "week", label: "Esta semana" },
];

/**
 * @param {Object} props
 * @param {string} [props.initialQuery=""] - Initial search query from URL parameter
 */
export function LibraryPage({ initialQuery = "" }: { initialQuery?: string }) {
  const headerRef = useRef<HTMLDivElement>(null);
  const filtersRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  const [sessions, setSessions] = useState<Awaited<ReturnType<typeof getSessions>>>([]);
  const [localQuery, setLocalQuery] = useState(initialQuery);
  const [libFilter, setLibFilter] = useState<LibraryFilter>("all");

  useFadeInStagger(headerRef, ".lib-header", { y: 16, stagger: 0.06, duration: 0.5, scale: 0.96, ease: "smooth" });
  useFadeInStagger(filtersRef, ".lib-filter", { y: 8, stagger: 0.04, duration: 0.35, delay: 0.15, ease: "smooth" });
  useFadeInStagger(searchRef, ".lib-search", { y: 8, duration: 0.4, delay: 0.3, ease: "smooth" });
  const query = localQuery.trim().toLowerCase();

  useEffect(() => {
    // Load on mount (client-only) and keep in sync afterwards
    function sync() { setSessions(getSessions()); }
    sync();
    window.addEventListener(SESSIONS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(SESSIONS_UPDATED_EVENT, sync);
  }, []);

  // Sync when the URL search param changes while already on this page
  // (App Router does not remount the component on same-route navigation).
  useEffect(() => {
    setLocalQuery(initialQuery);
  }, [initialQuery]);

  const filtered = useMemo(() => {
    let list = sessions;
    if (libFilter === "starred") list = list.filter((s) => s.starred);
    if (libFilter === "week") {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      list = list.filter((s) => new Date(s.createdAt) >= weekAgo);
    }
    if (!query) return list;
    return list.filter((s) => [s.title, s.course, s.sourceFileName, s.summary].join(" ").toLowerCase().includes(query));
  }, [query, sessions, libFilter]);

  function toggleStar(sessionId: string) {
    const current = sessions.find((session) => session.id === sessionId);
    if (!current) return;
    patchSession(sessionId, { starred: !current.starred });
    setSessions(getSessions());
  }

  return (
    <div className="space-y-4">
      <div ref={headerRef} className="flex items-center justify-between">
        <h1 className="lib-header font-serif text-[28px] font-medium leading-tight tracking-[-0.01em] text-c-text">Biblioteca</h1>
        <Link
          href="/dashboard"
          className="lib-header inline-flex items-center gap-[5px] rounded-btn border border-c-blue-border bg-c-blue-soft px-[10px] py-[5px] text-[11px] font-medium text-c-blue transition-colors hover:opacity-90"
        >
          <Plus className="h-[11px] w-[11px]" />
          Nueva sesión
        </Link>
      </div>

      <div ref={filtersRef} className="flex flex-wrap items-center gap-2">
        {LIB_FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setLibFilter(f.key)}
            className={`lib-filter rounded-pill px-3 py-1 text-[11px] transition-colors focus-visible:outline-none ${
              libFilter === f.key
                ? "border border-c-blue-border bg-c-blue-soft text-c-blue"
                : "border border-c-border text-c-muted hover:bg-c-surface-2"
            }`}
            aria-pressed={libFilter === f.key}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div ref={searchRef} className="relative">
        <Search className="lib-search pointer-events-none absolute left-[9px] top-1/2 h-[13px] w-[13px] -translate-y-1/2 text-c-muted" />
        <input
          value={localQuery}
          onChange={(e) => setLocalQuery(e.target.value)}
          placeholder="Buscar sesiones..."
          aria-label="Buscar sesiones en la biblioteca"
          className="lib-search h-[34px] w-full rounded-input border border-c-border bg-c-surface-2 pl-[28px] pr-3 text-[12px] text-c-text outline-none placeholder:text-c-muted focus:ring-1 focus:ring-c-blue-border"
        />
      </div>

      <SessionRecordsTable
        sessions={filtered}
        emptyTitle={sessions.length === 0 ? "Sin sesiones todavía" : query ? "Sin resultados" : "Nada por aquí"}
        emptyDescription={
          sessions.length === 0
            ? "Todas tus sesiones de estudio aparecen acá. Creá una desde Inicio para empezar."
            : "Probá con otra búsqueda o filtro."
        }
        onToggleStar={toggleStar}
      />
    </div>
  );
}
