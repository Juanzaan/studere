"use client";

import { dateFromLocalKey, localDayKey } from "@/lib/local-date";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

import { usePageEntrance } from "@/src/shared/hooks/useAnimations";
import { getSessions, SESSIONS_UPDATED_EVENT } from "@/lib/storage";
import { ANALYTICS_UPDATED_EVENT, getQuizAttempts, getFlashcardAttempts } from "@/lib/analytics-storage";
import type { StudySession, QuizAttempt, FlashcardAttempt } from "@/lib/types";
import { PageHeader } from "@/src/shared/components/PageHeader";

/**
 * Lazy-loaded Recharts panel — renders all analytics charts.
 *
 * The ~130 kB Recharts bundle is split into a separate chunk via
 * {@link next/dynamic} with `ssr: false`, so it only loads when the
 * analytics page is actually visited.
 */
const AnalyticsCharts = dynamic(
  () => import("@/components/analytics-charts").then((mod) => mod.AnalyticsCharts),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-80 items-center justify-center rounded-panel border border-c-border bg-c-surface">
        <span className="text-[12px] text-c-muted">Cargando gráficos...</span>
      </div>
    ),
  }
);

/**
 * Analytics dashboard — visualizes study progress, performance, and patterns.
 *
 * Shows stat cards (sessions, time, quiz score, flashcards reviewed) and
 * up to 5 Recharts charts via the lazily-loaded {@link AnalyticsCharts}.
 *
 * Entry animation: {@link usePageEntrance} (title, description, then the stats as one block).
 *
 * Adapted for mobile: charts stack vertically, grid collapses to single column.
 */
export function AnalyticsDashboard() {
  const rootRef = useRef<HTMLDivElement>(null);

  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttempt[]>([]);
  const [flashcardAttempts, setFlashcardAttempts] = useState<FlashcardAttempt[]>([]);
  const [mounted, setMounted] = useState(false);

  usePageEntrance(rootRef);

  useEffect(() => {
    function syncAnalytics() {
      try {
        const sessions = getSessions();
        const quizAttempts = getQuizAttempts();
        const flashcardAttempts = getFlashcardAttempts();
        setSessions(sessions);
        setQuizAttempts(quizAttempts);
        setFlashcardAttempts(flashcardAttempts);
        setMounted(true);
      } catch {
        setSessions([]);
        setQuizAttempts([]);
        setFlashcardAttempts([]);
        setMounted(true);
      }
    }

    syncAnalytics();
    window.addEventListener(SESSIONS_UPDATED_EVENT, syncAnalytics);
    window.addEventListener(ANALYTICS_UPDATED_EVENT, syncAnalytics);
    return () => {
      window.removeEventListener(SESSIONS_UPDATED_EVENT, syncAnalytics);
      window.removeEventListener(ANALYTICS_UPDATED_EVENT, syncAnalytics);
    };
  }, []);

  // ── Derived data for stat cards ───────────────────────────────
  const totalSessions = sessions.length;
  const totalMinutes = sessions.reduce((sum, s) => sum + (s.stats?.estimatedDurationMinutes ?? 0), 0);
  const avgQuizScore = quizAttempts.length > 0
    ? Math.round((quizAttempts.reduce((sum, a) => sum + ((a.correct ?? 0) / (a.total || 1)), 0) / quizAttempts.length) * 100)
    : 0;
  const totalReviews = flashcardAttempts.reduce((sum, attempt) => sum + (attempt.reviewed ?? 0), 0);

  // ── Derived data for charts (passed to AnalyticsCharts) ───────
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return localDayKey(d);
  });

  const sessionsByDay = last7Days.map((date) => ({
    date: dateFromLocalKey(date).toLocaleDateString("es-UY", { weekday: "short", day: "numeric" }),
    sesiones: sessions.filter((s) => s.createdAt && localDayKey(s.createdAt) === date).length,
    repasos: flashcardAttempts.filter((attempt) => attempt.timestamp && localDayKey(attempt.timestamp) === date).length,
  }));

  const courseMap = new Map<string, number>();
  sessions.forEach((s) => {
    const course = s.course || "Sin materia";
    courseMap.set(course, (courseMap.get(course) || 0) + 1);
  });
  // Six subjects and "Otras" for the rest, so the slices add up to the total.
  const coursesSorted = Array.from(courseMap.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
  const sessionsByCourse = coursesSorted.length > 6
    ? [...coursesSorted.slice(0, 5), { name: "Otras", value: coursesSorted.slice(5).reduce((sum, c) => sum + c.value, 0) }]
    : coursesSorted;

  const recentQuizAttempts = quizAttempts.slice(-10).map((a, i) => ({
    intento: i + 1,
    porcentaje: Math.round((a.correct / a.total) * 100),
  }));

  const conceptFreq = new Map<string, number>();
  sessions.forEach((s) => {
    (s.keyConcepts ?? []).forEach((c) => {
      conceptFreq.set(c.term, (conceptFreq.get(c.term) || 0) + 1);
    });
  });
  const topConcepts = Array.from(conceptFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([term, count]) => ({ term, count }));

  const studyMix = [
    { name: "Intentos de quiz", value: quizAttempts.length },
    { name: "Repasos de flashcards", value: flashcardAttempts.length },
    { name: "Sesiones creadas", value: sessions.length },
  ].filter((item) => item.value > 0);

  return (
    <div ref={rootRef} className="space-y-4">
      <PageHeader
        title="Estadísticas"
        description="Tus clases, tus repasos, cómo te va en los quiz y qué temas se repiten."
      />

      <dl data-enter="content" className="grid gap-4 grid-cols-2 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-panel border border-c-border bg-c-surface p-4 card-interactive flex flex-col gap-1">
          <dt className="text-[11px] text-c-muted">Sesiones</dt>
          <dd className="m-0 text-[20px] font-semibold tabular-nums text-c-text">{totalSessions}</dd>
        </div>
        <div className="rounded-panel border border-c-border bg-c-surface p-4 card-interactive flex flex-col gap-1">
          <dt className="text-[11px] text-c-muted">Duración de las clases</dt>
          <dd className="m-0 text-[20px] font-semibold tabular-nums text-c-text">{totalMinutes} min</dd>
        </div>
        <div className="rounded-panel border border-c-border bg-c-surface p-4 card-interactive flex flex-col gap-1">
          <dt className="text-[11px] text-c-muted">Promedio en quiz</dt>
          <dd className="m-0 text-[20px] font-semibold tabular-nums text-c-text">{quizAttempts.length > 0 ? `${avgQuizScore}%` : "—"}</dd>
        </div>
        <div className="rounded-panel border border-c-border bg-c-surface p-4 card-interactive flex flex-col gap-1">
          <dt className="text-[11px] text-c-muted">Tarjetas repasadas</dt>
          <dd className="m-0 text-[20px] font-semibold tabular-nums text-c-text">{totalReviews}</dd>
        </div>
      </dl>

      {mounted && (
        <AnalyticsCharts
          sessions={sessions}
          quizAttempts={quizAttempts}
          flashcardAttempts={flashcardAttempts}
          sessionsByDay={sessionsByDay}
          sessionsByCourse={sessionsByCourse}
          recentQuizAttempts={recentQuizAttempts}
          topConcepts={topConcepts}
          studyMix={studyMix}
          totalSessions={totalSessions}
        />
      )}
    </div>
  );
}
