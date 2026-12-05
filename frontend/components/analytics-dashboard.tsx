"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";

import { usePageEntrance } from "@/src/shared/hooks/useAnimations";
import { getSessions, SESSIONS_UPDATED_EVENT } from "@/lib/storage";
import { ANALYTICS_UPDATED_EVENT, getQuizAttempts, getFlashcardAttempts } from "@/lib/analytics-storage";
import { formatMinutes, summarizeAnalytics } from "@/lib/analytics-summary";
import { getMaterias, MATERIAS_UPDATED_EVENT, type Materia } from "@/lib/materias";
import type { StudySession, QuizAttempt, FlashcardAttempt } from "@/lib/types";
import { PageHeader } from "@/src/shared/components/PageHeader";

/**
 * Same grid and card heights as the real charts, so nothing jumps when the
 * Recharts chunk arrives.
 */
function ChartsSkeleton() {
  return (
    <div className="grid gap-5 xl:grid-cols-2" aria-hidden="true">
      {[0, 1].map((i) => (
        <div key={i} className="rounded-panel border border-c-border bg-c-surface p-4">
          <div className="mb-4 h-[18px] w-40 rounded bg-c-surface-2" />
          <div className="h-56 rounded-lg bg-c-surface-2/60 sm:h-64" />
        </div>
      ))}
    </div>
  );
}

/**
 * Lazy-loaded Recharts panel. The ~130 kB Recharts bundle is split into a
 * separate chunk via {@link next/dynamic} with `ssr: false`, so it only loads
 * when the analytics page is actually visited.
 */
const AnalyticsCharts = dynamic(
  () => import("@/components/analytics-charts").then((mod) => mod.AnalyticsCharts),
  { ssr: false, loading: ChartsSkeleton },
);

/**
 * Estadísticas: stat cards (classes, time, quiz average, cards reviewed) and
 * the charts. Everything comes from {@link summarizeAnalytics}, which only
 * counts quizzes and reviews of classes that still exist.
 *
 * Entry animation: {@link usePageEntrance} (title, description, then the stats as one block).
 */
export function AnalyticsDashboard() {
  const rootRef = useRef<HTMLDivElement>(null);

  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttempt[]>([]);
  const [flashcardAttempts, setFlashcardAttempts] = useState<FlashcardAttempt[]>([]);
  const [materias, setMaterias] = useState<Materia[]>([]);
  const [mounted, setMounted] = useState(false);

  usePageEntrance(rootRef);

  useEffect(() => {
    function syncAnalytics() {
      try {
        setSessions(getSessions());
        setQuizAttempts(getQuizAttempts());
        setFlashcardAttempts(getFlashcardAttempts());
        setMaterias(getMaterias());
      } catch {
        setSessions([]);
        setQuizAttempts([]);
        setFlashcardAttempts([]);
        setMaterias([]);
      }
      setMounted(true);
    }

    syncAnalytics();
    window.addEventListener(SESSIONS_UPDATED_EVENT, syncAnalytics);
    window.addEventListener(ANALYTICS_UPDATED_EVENT, syncAnalytics);
    window.addEventListener(MATERIAS_UPDATED_EVENT, syncAnalytics);
    return () => {
      window.removeEventListener(SESSIONS_UPDATED_EVENT, syncAnalytics);
      window.removeEventListener(ANALYTICS_UPDATED_EVENT, syncAnalytics);
      window.removeEventListener(MATERIAS_UPDATED_EVENT, syncAnalytics);
    };
  }, []);

  // Memoized so the charts get the same arrays until the data really changes
  // (new arrays would make Recharts replay its entrance animation).
  const summary = useMemo(
    () => summarizeAnalytics(sessions, quizAttempts, flashcardAttempts, undefined, materias),
    [sessions, quizAttempts, flashcardAttempts, materias],
  );

  const stats = [
    { label: "Clases", value: String(summary.totalSessions) },
    { label: "Duración de las clases", value: formatMinutes(summary.totalMinutes) },
    { label: "Promedio en quiz", value: summary.quizCount > 0 ? `${summary.avgQuizScore}%` : "—" },
    { label: "Tarjetas repasadas", value: String(summary.totalReviews) },
  ];

  return (
    <div ref={rootRef} className="space-y-4">
      <PageHeader
        title="Estadísticas"
        description="Tus clases, tus repasos, cómo te va en los quiz y qué temas se repiten."
      />

      <dl data-enter="content" className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col gap-1 rounded-panel border border-c-border bg-c-surface p-4">
            <dt className="text-[12px] text-c-muted">{stat.label}</dt>
            <dd className="m-0 text-[20px] font-semibold tabular-nums text-c-text">{stat.value}</dd>
          </div>
        ))}
      </dl>

      {mounted ? <AnalyticsCharts summary={summary} /> : <ChartsSkeleton />}
    </div>
  );
}
