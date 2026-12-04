/**
 * Seed data generator — creates realistic mock study data for development/testing.
 *
 * Writes the hand-written sessions in seed-content.ts, one per day over the last week,
 * plus quiz attempts and flashcard review history.
 *
 * Usage (browser console):
 *   import { seedMockData } from "@/lib/seed-data";
 *   seedMockData();
 *
 * Or visit /dev/seed for a clickable button.
 */

import type { StudySession, QuizAttempt, FlashcardAttempt, MindMapNode, TranscriptSegment } from "@/lib/types";
import { STORAGE_KEY } from "@/lib/storage";
import { QUIZ_KEY, FLASHCARD_KEY } from "@/lib/analytics-storage";
import { SEED_TOPICS, type SeedTopic } from "@/lib/seed-content";

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(9 + Math.floor(Math.random() * 8), Math.floor(Math.random() * 60));
  return d.toISOString();
}

function buildTranscript(lines: string[]): TranscriptSegment[] {
  return lines.map((text, i) => ({
    id: `seg-${i + 1}`,
    speaker: "Profesor",
    timestamp: `${String(i * 7).padStart(2, "0")}:${i % 2 ? "30" : "00"}`,
    text,
  }));
}

const ACCENTS: NonNullable<MindMapNode["accent"]>[] = ["blue", "green", "amber", "violet"];

function buildMindMap(topic: SeedTopic): MindMapNode {
  return {
    id: "root",
    label: topic.title,
    children: topic.map.map((branch, b) => ({
      id: `branch-${b + 1}`,
      label: branch.label,
      accent: ACCENTS[b % ACCENTS.length],
      children: branch.leaves.map((leaf, l) => ({ id: `leaf-${b + 1}-${l + 1}`, label: leaf })),
    })),
  };
}

/**
 * Seed localStorage with the demo sessions plus quiz/flashcard history.
 *
 * Call this from the browser console or the /dev/seed page.
 *
 * @example
 * ```ts
 * seedMockData(); // Adds data, dispatches update events
 * ```
 */
export function seedMockData(): void {
  const sessions: StudySession[] = SEED_TOPICS.map((t, i) => {
    const createdAt = daysAgo(i);
    const transcript = buildTranscript(t.transcript);
    const wordCount = 5200 + Math.floor(Math.random() * 2400);
    return {
      id: `seed-session-${i + 1}`,
      title: t.title,
      course: t.course,
      createdAt,
      starred: i < 3,
      sourceFileName: `${t.course.toLowerCase().replace(/\s+/g, "-").normalize("NFD").replace(/[\u0300-\u036f]/g, "")}-clase-${i + 1}.m4a`,
      sourceFileType: "audio/mp4",
      sourceKind: "audio",
      templateId: t.templateId,
      transcript,
      summary: t.summary,
      keyConcepts: t.concepts,
      flashcards: t.flashcards,
      quiz: t.quiz,
      actionItems: t.tasks.map((title, k) => ({
        id: `ai-${i + 1}-${k + 1}`,
        title,
        owner: "Yo",
        status: k === t.tasks.length - 1 && i % 2 === 0 ? ("completed" as const) : ("pending" as const),
        dueLabel: k === 0 ? "Próxima clase" : "Esta semana",
      })),
      mindMap: buildMindMap(t),
      bookmarks: [],
      comments: [],
      insights: [
        { id: `ins-${i + 1}-1`, label: "Conceptos", value: String(t.concepts.length), description: "Términos clave detectados en la clase.", tone: "neutral" as const },
        { id: `ins-${i + 1}-2`, label: "Para el examen", value: t.templateId === "exam-review" ? "Repaso" : "Clase", description: t.templateId === "exam-review" ? "Clase de repaso: priorizá el quiz y las flashcards." : "Clase con tema nuevo: empezá por el resumen.", tone: "good" as const },
      ],
      chatHistory: [],
      stats: {
        wordCount,
        segmentCount: transcript.length,
        estimatedDurationMinutes: Math.round(wordCount / 120),
      },
      studyMetrics: {
        completionRate: Math.round(60 + Math.random() * 40),
        quizAccuracy: Math.round(50 + Math.random() * 45),
        reviewCount: Math.floor(Math.random() * 5),
        lastReviewedAt: daysAgo(Math.floor(Math.random() * 3)),
      },
    };
  });

  const quizAttempts: QuizAttempt[] = [
    { sessionId: "seed-session-1", timestamp: daysAgo(1), correct: 2, total: 3 },
    { sessionId: "seed-session-1", timestamp: daysAgo(0), correct: 3, total: 3 },
    { sessionId: "seed-session-2", timestamp: daysAgo(2), correct: 2, total: 3 },
    { sessionId: "seed-session-2", timestamp: daysAgo(0), correct: 3, total: 3 },
    { sessionId: "seed-session-3", timestamp: daysAgo(3), correct: 3, total: 3 },
    { sessionId: "seed-session-3", timestamp: daysAgo(1), correct: 2, total: 3 },
    { sessionId: "seed-session-4", timestamp: daysAgo(4), correct: 3, total: 3 },
    { sessionId: "seed-session-5", timestamp: daysAgo(2), correct: 1, total: 3 },
    { sessionId: "seed-session-6", timestamp: daysAgo(1), correct: 3, total: 3 },
    { sessionId: "seed-session-7", timestamp: daysAgo(0), correct: 3, total: 3 },
  ];

  const flashcardAttempts: FlashcardAttempt[] = [
    { sessionId: "seed-session-1", timestamp: daysAgo(0), reviewed: 12 },
    { sessionId: "seed-session-1", timestamp: daysAgo(1), reviewed: 8 },
    { sessionId: "seed-session-2", timestamp: daysAgo(0), reviewed: 5 },
    { sessionId: "seed-session-2", timestamp: daysAgo(2), reviewed: 10 },
    { sessionId: "seed-session-3", timestamp: daysAgo(1), reviewed: 7 },
    { sessionId: "seed-session-3", timestamp: daysAgo(3), reviewed: 6 },
    { sessionId: "seed-session-4", timestamp: daysAgo(0), reviewed: 4 },
    { sessionId: "seed-session-5", timestamp: daysAgo(2), reviewed: 9 },
    { sessionId: "seed-session-6", timestamp: daysAgo(1), reviewed: 11 },
    { sessionId: "seed-session-7", timestamp: daysAgo(0), reviewed: 3 },
  ];

  // Write to localStorage
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    window.localStorage.setItem(QUIZ_KEY, JSON.stringify(quizAttempts));
    window.localStorage.setItem(FLASHCARD_KEY, JSON.stringify(flashcardAttempts));

    // Dispatch update events so the UI reactively refreshes
    window.dispatchEvent(new Event("studere:sessions-updated"));
    window.dispatchEvent(new Event("studere:analytics-updated"));

  } catch (e) {
    console.error("Seed data failed:", e);
  }
}

export type SeedVariant = "demo" | "worst" | "empty" | "one" | "huge";

/**
 * Dev-only stress fixtures (see /dev/seed?data=worst). Values are realistic
 * worst cases, not noise: long real course names, a one-letter title, an
 * unbreakable file name, counts of exactly 1, and a 1,000-class library.
 */
export function seedVariant(variant: SeedVariant): void {
  if (variant === "demo") return seedMockData();
  seedMockData();
  const all: StudySession[] = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");
  let sessions: StudySession[] = all;
  if (variant === "empty") sessions = [];
  if (variant === "one") {
    const s = all[0];
    sessions = [{ ...s, keyConcepts: s.keyConcepts.slice(0, 1), flashcards: s.flashcards.slice(0, 1), quiz: s.quiz.slice(0, 1), actionItems: s.actionItems.slice(0, 1) }];
  }
  if (variant === "worst") {
    const overrides: Partial<StudySession>[] = [
      { title: "Introducción a los sistemas de ecuaciones diferenciales ordinarias de primer orden y sus aplicaciones en modelos poblacionales", course: "Ecuaciones Diferenciales y Métodos Numéricos para Ingeniería" },
      { title: "X", course: "IA", sourceFileName: "grabacion_clase_2026-11-28_aula_magna_prof_rodriguez_fernandez_FINAL_v3_editado.m4a" },
      { title: "Teoría de la computación: autómatas finitos deterministas (AFD) vs no deterministas (AFN) — equivalencia", course: "Teoría de la Computación", keyConcepts: [], flashcards: [], quiz: [] },
      { title: "Clase sin título", course: "", actionItems: [] },
      { title: "Протоколы маршрутизации 🌐 y 路由协议", course: "Redes" },
    ];
    sessions = all.map((s, i) => (overrides[i] ? { ...s, ...overrides[i] } : s));
  }
  if (variant === "huge") {
    sessions = Array.from({ length: 1000 }, (_, i) => ({ ...all[i % all.length], id: `seed-huge-${i}`, title: `${all[i % all.length].title} (${i + 1})`, starred: i % 50 === 0 }));
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  window.dispatchEvent(new Event("studere:sessions-updated"));
}
