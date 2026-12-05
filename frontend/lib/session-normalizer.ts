/**
 * Session normalizer — validates, cleans, and backfills study session data.
 *
 * On read, every session passes through {@link normalizeSession} which:
 * - Normalizes transcript segments (ids; no invented speakers or times)
 * - Drops only broken items: concepts or tasks with no text, quiz questions
 *   with fewer than two options or an answer index that points nowhere, and
 *   cards that are exact repeats
 * - Backfills missing fields with defaults (action items, mind map, chat, insights)
 * - Recomputes studyMetrics from current data
 * - Backfills the materia fields: `materiaId` from the subject text (a
 *   virtual materia, `""` for "Sin materia") and `classDate` as the local day
 *   of `createdAt`
 */

import { StudySession, TranscriptSegment, Concept, Flashcard, QuizItem, ActionItem } from "@/lib/types";
import { itemId } from "@/lib/item-ids";
import { createActionItems, createMindMap, createInsights, createWelcomeChat } from "@/lib/session-utils";
import { virtualMateriaId } from "@/lib/materia-types";
import { localDayKey } from "@/lib/local-date";

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

function normalizeTranscriptSegment(segment: TranscriptSegment, index: number): TranscriptSegment {
  return {
    id: segment.id || `seg-${index + 1}`,
    // No invented speakers or times: a minute is only shown or cited when the
    // session says its transcript is timed (see StudySession.transcriptTimed).
    speaker: segment.speaker ?? "",
    timestamp: segment.timestamp ?? "",
    text: segment.text || "",
  };
}

/*
 * On read, only what would break the screen is dropped: an item with no text,
 * a quiz answer that points nowhere. Content judgements (short descriptions,
 * true/false questions, short tasks, similar questions) are not made here:
 * the student's material is shown as it was saved. Nothing is logged per
 * item: this runs on every read.
 */

export function normalizeKey(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function filterConcepts(concepts: Concept[]): Concept[] {
  const filtered: Concept[] = [];
  const seenTerms = new Set<string>();
  for (const c of concepts) {
    const term = (c?.term || "").trim();
    const description = (c?.description || "").trim();
    if (!term || !description) continue;
    const key = normalizeKey(term);
    if (seenTerms.has(key)) continue;
    seenTerms.add(key);
    filtered.push({ id: c.id || itemId("concept", term), term, description });
  }
  return filtered;
}

/**
 * `id`, or, when an earlier item of the same list already has it (the same
 * question twice with other options or answers), `id_2`, `id_3`... The first
 * occurrence keeps the plain id, so existing attempts stay attached to it.
 */
function uniqueId(id: string, used: Set<string>): string {
  let unique = id;
  for (let n = 2; used.has(unique); n++) unique = `${id}_${n}`;
  used.add(unique);
  return unique;
}

function dedupeFlashcards(cards: Flashcard[]): Flashcard[] {
  const deduped: Flashcard[] = [];
  const seen = new Set<string>();
  const ids = new Set<string>();
  for (const f of cards) {
    const question = (f?.question || "").trim();
    const answer = (f?.answer || "").trim();
    if (!question && !answer) continue;
    // Only the same card twice: similar questions ("insertar" / "eliminar") are different cards.
    const key = `${normalizeKey(question)}|${normalizeKey(answer)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push({
      id: uniqueId(f.id || itemId("card", question), ids),
      question,
      answer,
      confidence: ["easy", "good", "hard", "again"].includes(f.confidence || "") ? f.confidence : undefined,
    });
  }
  return deduped;
}

function validateQuiz(questions: QuizItem[]): QuizItem[] {
  const validated: QuizItem[] = [];
  const ids = new Set<string>();
  for (const q of questions) {
    const question = (q?.question || "").trim();
    const options = Array.isArray(q?.options) ? q.options.map((o) => String(o ?? "").trim()).filter(Boolean) : [];
    const correct = typeof q?.correct === "number" ? q.correct : 0;
    const explanation = (q?.explanation || "").trim();
    // True/false questions have two options and are kept.
    if (!question || options.length < 2) continue;
    if (correct < 0 || correct >= options.length) continue;
    validated.push({ id: uniqueId(q.id || itemId("quiz", question), ids), question, options, correct, explanation });
  }
  return validated;
}

function validateTasks(items: ActionItem[]): ActionItem[] {
  return items.filter((item) => (item?.title || "").trim().length > 0);
}

/** Normalize a 0-1 scale value to 0-100 and clamp to [0, 100]. */
function normalizePercentage(value: number | undefined | null): number {
  if (typeof value !== "number" || Number.isNaN(value)) return 0;
  let v = value;
  if (v <= 1) v = v * 100;
  return Math.min(100, Math.max(0, Math.round(v)));
}

/**
 * Normalize and validate a session on read.
 *
 * Applies all filters (concepts, flashcards, quiz, tasks) and backfills
 * missing derived fields (actionItems, mindMap, bookmarks, comments,
 * chatHistory, stats, studyMetrics, insights). Ensures backward compatibility
 * with older session formats (e.g. summary as string[] → string).
 *
 * @param raw - Raw session data (possibly from localStorage)
 * @returns A fully normalized, validated StudySession
 */
export function normalizeSession(raw: StudySession): StudySession {
  const transcript = (raw.transcript || []).map(normalizeTranscriptSegment);
  // Backward compat: old sessions stored summary as string[], new ones as string
  const summary: string = Array.isArray((raw as any).summary)
    ? (raw as any).summary.join("\n\n")
    : (typeof raw.summary === "string" ? raw.summary : "");

  const keyConcepts = filterConcepts(Array.isArray(raw.keyConcepts) ? raw.keyConcepts : []);
  const flashcards = dedupeFlashcards(Array.isArray(raw.flashcards) ? raw.flashcards : []);
  const quiz = validateQuiz(Array.isArray(raw.quiz) ? raw.quiz : []);
  const studyMetrics = {
    completionRate: typeof raw.studyMetrics?.completionRate === "number"
      ? normalizePercentage(raw.studyMetrics.completionRate)
      : Math.min(100, Math.max(0, Math.round(((raw.actionItems?.filter((item) => item.status === "completed").length || 0) / Math.max(raw.actionItems?.length || 3, 1)) * 100))),
    quizAccuracy: normalizePercentage(raw.studyMetrics?.quizAccuracy),
    reviewCount: raw.studyMetrics?.reviewCount ?? 0,
    lastReviewedAt: raw.studyMetrics?.lastReviewedAt,
  };

  // `undefined` = never had the field (backfill with smart defaults).
  // Explicit `[]` = the user intentionally emptied it — do NOT resurrect.
  const hasChatHistory = raw.chatHistory !== undefined && Array.isArray(raw.chatHistory);
  const hasActionItems = raw.actionItems !== undefined && Array.isArray(raw.actionItems);

  const derivedWordCount = transcript.reduce((sum, item) => sum + item.text.split(/\s+/).filter(Boolean).length, 0);
  const derivedDuration = Math.max(5, Math.round(derivedWordCount / 110));
  const stats = {
    wordCount: raw.stats?.wordCount ?? derivedWordCount,
    segmentCount: raw.stats?.segmentCount ?? transcript.length,
    estimatedDurationMinutes: raw.stats?.estimatedDurationMinutes ?? derivedDuration,
  };

  const createdAt = typeof raw.createdAt === "string" && !Number.isNaN(new Date(raw.createdAt).getTime())
    ? raw.createdAt
    : new Date().toISOString();

  const baseSession: StudySession = {
    ...raw,
    starred: raw.starred ?? false,
    templateId: raw.templateId ?? "class-summary",
    createdAt,
    // An explicit "" (moved to "Sin materia") is kept; only a missing id is derived.
    materiaId: typeof raw.materiaId === "string" ? raw.materiaId : virtualMateriaId(raw.course ?? ""),
    // The local day, never the UTC slice: an evening class stays on its day.
    classDate: typeof raw.classDate === "string" && DAY_KEY.test(raw.classDate) ? raw.classDate : localDayKey(createdAt),
    transcript,
    transcriptTimed: raw.transcriptTimed === true,
    summary,
    keyConcepts,
    flashcards,
    quiz,
    actionItems: hasActionItems ? validateTasks(raw.actionItems) : createActionItems({
      id: raw.id,
      summary,
      keyConcepts,
      quiz,
      transcript,
    }),
    mindMap: raw.mindMap ?? createMindMap({
      id: raw.id,
      title: raw.title,
      summary,
      keyConcepts,
      quiz,
    }),
    bookmarks: Array.isArray(raw.bookmarks) ? raw.bookmarks : [],
    comments: Array.isArray(raw.comments) ? raw.comments : [],
    chatHistory: hasChatHistory ? raw.chatHistory.slice(-100) : createWelcomeChat({
      id: raw.id,
      title: raw.title,
      course: raw.course,
      summary,
    }),
    stats,
    studyMetrics,
    insights: raw.insights?.length ? raw.insights : createInsights({
      keyConcepts,
      stats,
      studyMetrics,
      quiz,
      summary,
    }),
  };

  return baseSession;
}
