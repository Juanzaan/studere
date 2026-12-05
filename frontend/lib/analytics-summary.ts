import { dateFromLocalKey, localDayKey } from "@/lib/local-date";
import { virtualMateriaId, type Materia } from "@/lib/materia-types";
import type { FlashcardAttempt, QuizAttempt, StudySession } from "@/lib/types";

export type AnalyticsSummary = {
  totalSessions: number;
  totalMinutes: number;
  quizCount: number;
  /** Mean of the attempts' percentages, 0 when there are none. */
  avgQuizScore: number;
  totalReviews: number;
  sessionsByDay: { date: string; sesiones: number; repasos: number }[];
  sessionsByCourse: { name: string; value: number }[];
  recentQuizAttempts: { intento: number; porcentaje: number }[];
  /** Concepts that come back in two or more classes, most repeated first. */
  repeatedConcepts: { term: string; count: number }[];
  /** Average quiz result per materia, weakest first. */
  quizByCourse: { course: string; score: number; attempts: number }[];
};

const percent = (a: QuizAttempt) => a.correct / a.total;

/** "45 min", "1 h", "6 h 9 min". */
export function formatMinutes(total: number): string {
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/**
 * Everything the Estadísticas page shows, from what is stored in this
 * browser. Quiz and flashcard history is kept per class but outlives a
 * deleted class, so attempts are only counted for classes that still exist.
 *
 * Subjects are grouped by materia (`materiaId`, or the id derived from the
 * subject text for a class read without normalizing), so "Álgebra Lineal"
 * and "algebra lineal" count as one. Each group is labelled with the
 * materia's name from `materias`, else the first spelling seen.
 */
export function summarizeAnalytics(
  sessions: StudySession[],
  allQuiz: QuizAttempt[],
  allCards: FlashcardAttempt[],
  now = new Date(),
  materias: Pick<Materia, "id" | "name">[] = [],
): AnalyticsSummary {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const labels = new Map(materias.map((m) => [m.id, m.name]));
  const materiaOf = (s: StudySession) => {
    const id = typeof s.materiaId === "string" ? s.materiaId : virtualMateriaId(s.course ?? "");
    if (!labels.has(id)) labels.set(id, id === "" ? "Sin materia" : s.course?.trim() || "Sin materia");
    return id;
  };
  const label = (id: string) => labels.get(id) ?? "Sin materia";
  const quiz = allQuiz.filter((a) => byId.has(a.sessionId) && a.total > 0);
  const cards = allCards.filter((a) => byId.has(a.sessionId));

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (6 - i));
    return localDayKey(d);
  });
  const sessionsByDay = days.map((day) => ({
    date: dateFromLocalKey(day).toLocaleDateString("es-UY", { weekday: "short", day: "numeric" }),
    sesiones: sessions.filter((s) => s.createdAt && localDayKey(s.createdAt) === day).length,
    repasos: cards.filter((a) => a.timestamp && localDayKey(a.timestamp) === day).length,
  }));

  const courseCount = new Map<string, number>();
  for (const s of sessions) {
    const id = materiaOf(s);
    courseCount.set(id, (courseCount.get(id) || 0) + 1);
  }
  // Six subjects at most: the rest go into "Otras", so the slices add up.
  const courses = [...courseCount].map(([id, value]) => ({ name: label(id), value })).sort((a, b) => b.value - a.value);
  const sessionsByCourse =
    courses.length > 6
      ? [...courses.slice(0, 5), { name: "Otras", value: courses.slice(5).reduce((sum, c) => sum + c.value, 0) }]
      : courses;

  // A concept counts once per class; the first spelling seen is the label.
  const concepts = new Map<string, { term: string; count: number }>();
  for (const s of sessions) {
    const seen = new Set<string>();
    for (const c of s.keyConcepts ?? []) {
      const term = c.term?.trim();
      if (!term) continue;
      const key = term.toLocaleLowerCase("es");
      if (seen.has(key)) continue;
      seen.add(key);
      const entry = concepts.get(key);
      if (entry) entry.count++;
      else concepts.set(key, { term, count: 1 });
    }
  }
  const repeatedConcepts = [...concepts.values()]
    .filter((c) => c.count >= 2)
    .sort((a, b) => b.count - a.count || a.term.localeCompare(b.term, "es"))
    .slice(0, 8);

  const perCourse = new Map<string, number[]>();
  for (const a of quiz) {
    const id = materiaOf(byId.get(a.sessionId)!);
    perCourse.set(id, [...(perCourse.get(id) ?? []), percent(a)]);
  }
  const quizByCourse = [...perCourse]
    .map(([id, scores]) => ({
      course: label(id),
      score: Math.round((scores.reduce((x, y) => x + y, 0) / scores.length) * 100),
      attempts: scores.length,
    }))
    .sort((a, b) => a.score - b.score || a.course.localeCompare(b.course, "es"));

  return {
    totalSessions: sessions.length,
    totalMinutes: sessions.reduce((sum, s) => sum + (s.stats?.estimatedDurationMinutes ?? 0), 0),
    quizCount: quiz.length,
    avgQuizScore: quiz.length ? Math.round((quiz.reduce((sum, a) => sum + percent(a), 0) / quiz.length) * 100) : 0,
    totalReviews: cards.reduce((sum, a) => sum + (a.reviewed ?? 0), 0),
    sessionsByDay,
    sessionsByCourse,
    recentQuizAttempts: quiz.slice(-10).map((a, i) => ({ intento: i + 1, porcentaje: Math.round(percent(a) * 100) })),
    repeatedConcepts,
    quizByCourse,
  };
}
