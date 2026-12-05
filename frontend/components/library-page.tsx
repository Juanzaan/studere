"use client";

import { matchesQuery } from "@/lib/search";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { usePageEntrance } from "@/src/shared/hooks/useAnimations";
import { patchSession } from "@/lib/storage";
import { useStoredSessions } from "@/src/shared/hooks/useStoredSessions";
import { SessionRecordsTable } from "@/components/session-records-table";
import { PageHeader } from "@/src/shared/components/PageHeader";
import { formatStorageSize, measureStorageUsage, STORAGE_WARN_RATIO, type StorageUsage } from "@/lib/storage-usage";
import { BackupControls } from "@/components/backup-controls";

/** How full this browser's storage is, with what to do when it is getting there. */
function StorageMeter({ usage, count }: { usage: StorageUsage; count: number }) {
  const pct = Math.round(usage.ratio * 100);
  const warn = usage.ratio >= STORAGE_WARN_RATIO;
  return (
    <div className="rounded-card border border-c-border bg-c-surface px-3 py-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[11px]">
        <p className="text-c-muted">
          <span className="font-medium text-c-text">{count} {count === 1 ? "clase" : "clases"}</span>
          {" · "}
          {formatStorageSize(usage.usedChars)} de unos {formatStorageSize(usage.budgetChars)} que guarda este navegador
        </p>
        <p className={`tabular-nums ${warn ? "font-medium text-c-red" : "text-c-muted"}`}>{pct}% usado</p>
      </div>
      <div
        className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-c-surface-2"
        role="meter"
        aria-label="Espacio usado en este navegador"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div
          className={`h-full w-full origin-left rounded-full ${warn ? "bg-c-red" : usage.ratio >= 0.5 ? "bg-c-amber" : "bg-c-teal"}`}
          style={{ transform: `scaleX(${Math.max(usage.ratio, 0.01)})` }}
        />
      </div>
      {warn && (
        <p className="mt-2 text-[11px] leading-relaxed text-c-text">
          Queda poco lugar. Descargá en Markdown las clases que ya no repasás y eliminálas: lo descargado no ocupa espacio acá.
        </p>
      )}
    </div>
  );
}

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
  const rootRef = useRef<HTMLDivElement>(null);

  const router = useRouter();
  const [stored, reloadSessions] = useStoredSessions();
  const sessions = stored ?? [];
  const [localQuery, setLocalQuery] = useState(initialQuery);
  const [libFilter, setLibFilter] = useState<LibraryFilter>("all");

  usePageEntrance(rootRef);
  // Measured after the sessions load (and again whenever they change).
  const [usage, setUsage] = useState<StorageUsage | null>(null);
  useEffect(() => {
    if (stored === null) return;
    let active = true;
    void measureStorageUsage().then((next) => {
      if (active) setUsage(next);
    });
    return () => {
      active = false;
    };
  }, [stored]);
  const query = localQuery.trim().toLowerCase();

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
    // Title, subject, file, summary and the study material itself.
    return list.filter((s) => matchesQuery([
      s.title, s.course, s.sourceFileName, s.summary,
      ...s.keyConcepts.map((c) => `${c.term} ${c.description}`),
      ...s.flashcards.map((f) => `${f.question} ${f.answer}`),
    ], query));
  }, [query, sessions, libFilter]);

  function toggleStar(sessionId: string) {
    const current = sessions.find((session) => session.id === sessionId);
    if (!current) return;
    patchSession(sessionId, { starred: !current.starred });
    reloadSessions();
  }

  return (
    <div ref={rootRef} className="space-y-4">
      <PageHeader
        title="Biblioteca"
        description="Todas tus clases, guardadas en este navegador."
        actions={
        <Link
          href="/dashboard"
          className="tap inline-flex items-center justify-center gap-[5px] rounded-btn border border-c-blue-border bg-c-blue-soft px-[10px] py-[5px] text-[12px] font-medium text-c-blue transition-colors hover:opacity-90"
        >
          <Plus className="h-[11px] w-[11px]" />
          Nueva sesión
        </Link>
        }
      />

      <div data-enter="content" className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {LIB_FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setLibFilter(f.key)}
            className={`tap inline-flex items-center rounded-pill px-3 py-1 text-[12px] transition-colors ${
              libFilter === f.key
                ? "border border-c-blue-border bg-c-blue-soft text-c-blue"
                : "border border-c-border bg-c-surface text-c-muted hover:bg-c-surface-2"
            }`}
            aria-pressed={libFilter === f.key}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div>
        <div className="relative">
        <Search className="pointer-events-none absolute left-[10px] top-1/2 z-10 h-[13px] w-[13px] -translate-y-1/2 text-c-muted" />
        <input
          value={localQuery}
          onChange={(e) => setLocalQuery(e.target.value)}
          placeholder="Buscar clases..."
          aria-label="Buscar clases en la biblioteca"
          className="h-[34px] w-full rounded-input border border-c-border bg-c-surface pl-[30px] pr-3 text-[12px] text-c-text outline-hidden placeholder:text-c-muted focus-visible:ring-2 focus-visible:ring-c-ring"
        />
        </div>
      </div>

      {usage && sessions.length > 0 && <StorageMeter usage={usage} count={sessions.length} />}
      {stored !== null && <BackupControls />}

      <SessionRecordsTable
        sessions={stored === null ? null : filtered}
        emptyTitle={sessions.length === 0 ? "Sin clases todavía" : query ? "Sin resultados" : "Nada por aquí"}
        emptyDescription={
          sessions.length === 0
            ? "Todas tus clases aparecen acá. Subí la primera desde Inicio."
            : "Probá con otra búsqueda o filtro."
        }
        emptyAction={sessions.length === 0 ? { label: "Subir una clase", onClick: () => router.push("/dashboard") } : undefined}
        onToggleStar={toggleStar}
      />
      </div>
    </div>
  );
}
