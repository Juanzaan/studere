"use client";

import { localDayKey } from "@/lib/local-date";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { usePageEntrance } from "@/src/shared/hooks/useAnimations";
import { UsageCard } from "@/components/usage-chip";
import { seedMockData } from "@/lib/seed-data";
import {
  ArrowRight,
  Flame,
} from "lucide-react";
import { IconRecord, IconStude, IconUpload } from "@/components/brand/icons";

import { ANALYTICS_UPDATED_EVENT, getFlashcardAttempts, getQuizAttempts } from "@/lib/analytics-storage";
import { getSessions, patchSession, SESSIONS_UPDATED_EVENT } from "@/lib/storage";
import { StudySession } from "@/lib/types";
import { calculateStreak } from "@/lib/session-utils";
import { AudioRecorderWidget } from "@/components/audio-recorder-widget";
import { SessionComposerCard } from "@/components/session-composer-card";
import { SessionRecordsTable } from "@/components/session-records-table";

type ComposerMode = "upload" | "record" | "online" | "url" | "screen";

/** Filter options for the session records table on the dashboard. */
type RecordFilter = "recent" | "starred" | "created";

/**
 * Quick-action buttons displayed in the dashboard hero section.
 * Each defines a creation mode, label, icon, and whether it's the primary action.
 */
const QUICK_ACTIONS: Array<{
  mode: ComposerMode;
  label: string;
  sublabel: string;
  icon: typeof IconUpload;
  primary: boolean;
}> = [
  { mode: "record", label: "Grabar audio", sublabel: "Mic del dispositivo", icon: IconRecord, primary: false },
  { mode: "upload", label: "Subir y transcribir", sublabel: "Audio, video, texto o foto", icon: IconUpload, primary: true },
];

const RECORD_FILTERS: { key: RecordFilter; label: string }[] = [
  { key: "recent", label: "Recientes" },
  { key: "starred", label: "Destacadas" },
  { key: "created", label: "Hoy" },
];

/** Return a time-appropriate greeting based on the current hour. */
function greetingByHour() {
  const hour = new Date().getHours();
  if (hour < 12) return "Buenos días";
  if (hour < 18) return "Buenas tardes";
  return "Buenas noches";
}

/**
 * Reads `?nueva=1&materia=<id>` (the materia page's "Grabar clase") and asks
 * the dashboard to open the composer with that materia. Its own component
 * inside a Suspense boundary: `useSearchParams` would otherwise opt the whole
 * dashboard out of the static render.
 */
function NewClassRequest({ onRequest }: { onRequest: (materiaId: string) => void }) {
  const params = useSearchParams();
  const nueva = params.get("nueva") === "1";
  const materia = params.get("materia") ?? "";
  useEffect(() => {
    if (nueva) onRequest(materia);
  }, [nueva, materia, onRequest]);
  return null;
}

const noSubscribe = () => () => {};
/** The greeting depends on the visitor's clock, which the server does not know. */
function useGreeting() {
  return useSyncExternalStore(noSubscribe, greetingByHour, () => "Hola");
}

/**
 * Main dashboard page — the user's home screen.
 *
 * Displays:
 * - Time-based greeting with quick-action buttons (record, upload)
 * - Audio recorder or session composer widget (toggled by quick actions)
 * - Stat cards (sessions, flashcards, quizzes) with stagger animation
 * - Streak indicator, filterable session records table
 * - Right column: Stude AI prompt card and today's demo quota
 *
 * Entrance: the shared page choreography (usePageEntrance): greeting, then
 * the quick actions, then the rest as one block.
 * Listens to {@link SESSIONS_UPDATED_EVENT} and {@link ANALYTICS_UPDATED_EVENT}.
 * `?nueva=1&materia=<id>` (a materia's "Grabar clase") opens the composer,
 * scrolled into view and focused, with that materia chosen.
 */
export function DashboardHome() {
  const rootRef = useRef<HTMLDivElement>(null);
  const greeting = useGreeting();

  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [quizAttemptsCount, setQuizAttemptsCount] = useState(0);
  const [flashcardAttemptsCount, setFlashcardAttemptsCount] = useState(0);
  const [flashcardsReviewed, setFlashcardsReviewed] = useState(0);
  // Closed by default so returning students see their classes first; it opens
  // by itself only when there is nothing yet.
  const [composerMode, setComposerMode] = useState<ComposerMode | null>(null);
  const [recordFilter, setRecordFilter] = useState<RecordFilter>("recent");
  // Opened from a link (`?nueva=1`): the materia to preselect, and focus the composer once.
  const [request, setRequest] = useState<{ materiaId: string } | null>(null);

  const openFromLink = useCallback((materiaId: string) => {
    setRequest({ materiaId });
    setComposerMode((mode) => (mode === "record" ? mode : "upload"));
  }, []);

  // Same entrance as every page: greeting leads, the quick actions follow,
  // the rest fades in as one block (see usePageEntrance).
  usePageEntrance(rootRef);

  useEffect(() => {
    function syncDashboard() {
      const sessions = getSessions();
      const quizAttempts = getQuizAttempts();
      const flashcardAttempts = getFlashcardAttempts();

      setSessions(sessions);
      if (sessions.length === 0) setComposerMode((mode) => mode ?? "upload");
      setQuizAttemptsCount(quizAttempts.length);
      setFlashcardAttemptsCount(flashcardAttempts.length);
      setFlashcardsReviewed(flashcardAttempts.reduce((sum, attempt) => sum + (attempt.reviewed ?? 0), 0));
    }

    syncDashboard();
    window.addEventListener(SESSIONS_UPDATED_EVENT, syncDashboard);
    window.addEventListener(ANALYTICS_UPDATED_EVENT, syncDashboard);
    return () => {
      window.removeEventListener(SESSIONS_UPDATED_EVENT, syncDashboard);
      window.removeEventListener(ANALYTICS_UPDATED_EVENT, syncDashboard);
    };
  }, []);

  const filteredSessions = useMemo(() => {
    if (recordFilter === "starred") return sessions.filter((session) => session.starred);
    if (recordFilter === "created") {
      const today = localDayKey(new Date());
      return sessions.filter((session) => session.createdAt && localDayKey(session.createdAt) === today);
    }
    return sessions;
  }, [recordFilter, sessions]);

  const streak = calculateStreak(sessions);
  const latestSession = sessions[0];

  /** Refresh sessions list from storage. */
  const refreshSessions = useCallback(() => {
    setSessions(getSessions());
  }, []);

  /** Fill this browser with the hand-written demo classes. */
  const loadExamples = useCallback(() => {
    seedMockData();
    refreshSessions();
  }, [refreshSessions]);

  /** Toggle the starred status of a session and refresh the list. */
  const toggleStar = useCallback((sessionId: string) => {
    const session = sessions.find((s) => s.id === sessionId);
    if (!session) return;
    patchSession(sessionId, { starred: !session.starred });
    refreshSessions();
  }, [sessions, refreshSessions]);

  return (
    <div ref={rootRef} className="space-y-4">
      {/* HERO */}
      <section className="space-y-4 pt-1">
        <div>
          <h1 data-enter="lead" className="font-serif text-[28px] font-medium leading-tight tracking-[-0.01em] text-c-text">{greeting}</h1>
          <p data-enter="support" className="mt-1 text-[12px] text-c-muted">Convirtamos la clase de hoy en material de estudio.</p>
        </div>
        <div data-enter="support" className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.mode}
                onClick={() => setComposerMode((mode) => (mode === action.mode ? null : action.mode))}
                aria-expanded={composerMode === action.mode}
                className={`flex cursor-pointer items-center gap-3 rounded-card border p-3 text-left transition-colors hover:border-c-blue-border ${
                  composerMode === action.mode || (composerMode === null && action.primary)
                    ? "border-c-blue-border bg-c-blue-soft"
                    : "border-c-border bg-c-surface"
                }`}
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-btn bg-c-surface-2">
                  <Icon className="h-[15px] w-[15px] text-c-blue" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-medium text-c-text">{action.label}</p>
                  <p className="truncate text-[10px] text-c-muted">{action.sublabel}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <Suspense fallback={null}>
        <NewClassRequest onRequest={openFromLink} />
      </Suspense>
      {composerMode === "record" && <AudioRecorderWidget initialMateriaId={request?.materiaId} />}
      {composerMode === "upload" && (
        <SessionComposerCard
          mode={composerMode}
          onCreated={refreshSessions}
          initialMateriaId={request?.materiaId}
          autoFocus={request !== null}
        />
      )}

      {/* 2-COLUMN GRID */}
      <div data-enter="content" className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
        {/* LEFT */}
        <div className="space-y-4">
          <section className="rounded-panel border border-c-border bg-c-surface p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-c-text">Resumen de actividad</h2>
              <Link href="/analytics" className="tap inline-flex items-center justify-end text-[12px] text-c-muted transition-colors hover:text-c-text">Ver todo</Link>
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
              <div className="min-w-0 rounded-card bg-c-surface-2 p-2.5 card-interactive sm:p-3">
                <dt className="truncate text-[11px] text-c-muted">Clases</dt>
                <dd className="m-0 text-[20px] font-semibold tabular-nums text-c-blue">{sessions.length}</dd>
              </div>
              <div className="min-w-0 rounded-card bg-c-surface-2 p-2.5 card-interactive sm:p-3">
                <dt className="truncate text-[11px] text-c-muted">Repasos</dt>
                <dd className="m-0 text-[20px] font-semibold tabular-nums text-c-teal">{flashcardsReviewed}</dd>
              </div>
              <div className="min-w-0 rounded-card bg-c-surface-2 p-2.5 card-interactive sm:p-3">
                <dt className="truncate text-[11px] text-c-muted">Quizzes</dt>
                <dd className="m-0 text-[20px] font-semibold tabular-nums text-c-violet">{quizAttemptsCount}</dd>
              </div>
            </dl>
            <div className="mt-3 rounded-card border border-c-amber-border bg-c-amber-soft p-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 font-serif text-[24px] font-medium text-c-amber"><Flame className="h-5 w-5" aria-hidden="true" />{streak}</span>
                <div>
                  <p className="text-[12px] font-medium text-c-text">Días seguidos</p>
                  <p className="text-[10px] text-c-muted">Racha de estudio</p>
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[13px] font-semibold text-c-text">Mis clases</h2>
              <div className="flex flex-wrap gap-2">
                {RECORD_FILTERS.map((f) => (
                  <button
                    key={f.key}
                    onClick={() => setRecordFilter(f.key)}
                    className={`tap inline-flex items-center rounded-pill px-3 py-1 text-[12px] transition-colors ${
                      recordFilter === f.key
                        ? "border border-c-blue-border bg-c-blue-soft text-c-blue"
                        : "border border-c-border bg-c-surface text-c-muted hover:bg-c-surface-2"
                    }`}
                    aria-pressed={recordFilter === f.key}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <SessionRecordsTable
              sessions={filteredSessions}
              emptyTitle={sessions.length === 0 ? "Sin clases todavía" : "Nada por aquí"}
              emptyDescription={
                sessions.length === 0
                  ? "Subí una grabación o pegá apuntes arriba, o cargá clases de ejemplo para recorrer la app."
                  : "Probá con otro filtro."
              }
              // The examples replace the account's data: offer them only to an empty account.
              emptyAction={sessions.length === 0 ? { label: "Cargar clases de ejemplo", onClick: loadExamples } : undefined}
              onToggleStar={toggleStar}
            />
          </section>
        </div>

        {/* RIGHT */}
        <div className="space-y-4">
          <section className="rounded-panel border border-c-border bg-c-surface p-4 card-interactive">
            <div className="inline-flex items-center gap-[5px] rounded-pill border border-c-blue-border bg-c-blue-soft px-2 py-1 text-[10px] text-c-blue">
              <IconStude className="h-3 w-3" />
              Stude IA
            </div>
            <h3 className="mt-3 text-[14px] font-semibold text-c-text">Preguntale a la IA sobre tu última clase</h3>
            <p className="mt-2 text-[11px] leading-relaxed text-c-muted">
              {latestSession
                ? `Abrí "${latestSession.title}" y pedí resumen, prep para examen o flashcards.`
                : "Creá una sesión y Stude va a resumir, organizar y ayudarte a repasar."}
            </p>
            {latestSession ? (
              <Link
                href={`/sessions/${latestSession.id}`}
                className="mt-4 inline-flex items-center gap-2 rounded-btn bg-c-blue px-3 py-2 text-[12px] font-medium text-c-on-blue transition-opacity hover:opacity-90"
              >
                Abrir la última clase
                <ArrowRight className="h-[13px] w-[13px]" />
              </Link>
            ) : (
              <button
                onClick={loadExamples}
                className="mt-4 inline-flex items-center gap-2 rounded-btn border border-c-border px-3 py-2 text-[12px] font-medium text-c-text transition-colors hover:bg-c-surface-2"
              >
                Cargar clases de ejemplo
                <ArrowRight className="h-[13px] w-[13px]" />
              </button>
            )}
          </section>

          <UsageCard />
        </div>
      </div>
    </div>
  );
}
