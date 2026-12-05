/**
 * Materias: one folder per subject, holding its classes, programme and
 * bibliography.
 *
 * The list is the stored materias (IndexedDB `materias` store through the
 * storage cache, or `studere.materias.v1` in localStorage fallback mode, see
 * `lib/storage.ts`) plus a "virtual" materia for every `materiaId` that the
 * classes carry and no stored record has. Classes get a `materiaId` on read
 * from their subject text (`virtualMateriaId`), so existing classes are
 * grouped by subject without rewriting them. A virtual materia is stored the
 * first time it is edited ({@link saveMateria}), under the same id.
 *
 * Stored materias are normalized on read; writes go through `lib/storage.ts`
 * (stamped with `updatedAt`, deletes tombstoned in IndexedDB).
 */

import { dateFromLocalKey, localDayKey, shiftLocalDay } from "@/lib/local-date";
import {
  virtualMateriaId,
  type BibItem,
  type Materia,
  type ProgrammeDraft,
  type SemesterPeriod,
  type Topic,
  type TopicStatus,
  type Week,
} from "@/lib/materia-types";
import { semesterContains } from "@/lib/materia-resolve";
import { normalizeKey } from "@/lib/session-normalizer";
import { deleteSession, getCachedMaterias, getSessions, patchSession, removeMateria, writeMaterias } from "@/lib/storage";
import type { StudySession } from "@/lib/types";

export { MATERIAS_UPDATED_EVENT } from "@/lib/storage";
export { virtualMateriaId } from "@/lib/materia-types";
export type { BibItem, Materia, ProgrammeDraft, Topic, TopicStatus, Week } from "@/lib/materia-types";

const PERIODS: SemesterPeriod[] = ["1", "2", "anual", "verano"];
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** The semester a date falls in: January to July is the first, August to December the second. */
export function currentSemester(now: Date = new Date()): Materia["semester"] {
  return { year: now.getFullYear(), period: now.getMonth() <= 6 ? "1" : "2" };
}

/**
 * Whether a materia's semester is running on `now`: the semester of the date
 * ({@link currentSemester}), `anual` of this year, and `verano` of this year in
 * January and February (the southern-hemisphere summer, as in Uruguay).
 */
export function isCurrentSemester(semester: Materia["semester"], now: Date = new Date()): boolean {
  return semesterContains(semester, now);
}

/** "1er semestre 2027", "2do semestre 2027", "Anual 2027", "Verano 2027". */
export function semesterLabel(semester: Materia["semester"]): string {
  const name = { "1": "1er semestre", "2": "2do semestre", anual: "Anual", verano: "Verano" }[semester.period];
  return `${name} ${semester.year}`;
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object";
const text = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);
const hasId = (value: unknown): value is Record<string, unknown> & { id: string } => isObject(value) && typeof value.id === "string";

/** Shape a stored materia for the screen (normalize on read; the record is not rewritten). */
function normalizeMateria(raw: Partial<Materia> & { id: string }): Materia {
  const createdAt = text(raw.createdAt) ?? text(raw.updatedAt) ?? new Date().toISOString();
  const semester = isObject(raw.semester) &&
    typeof raw.semester.year === "number" &&
    PERIODS.includes(raw.semester.period as SemesterPeriod)
    ? { year: raw.semester.year, period: raw.semester.period }
    : currentSemester(new Date(createdAt));
  const topics: Topic[] = (Array.isArray(raw.topics) ? raw.topics : []).filter(hasId).map((topic, index) => ({
    ...topic,
    title: text(topic.title) ?? "",
    order: typeof topic.order === "number" ? topic.order : index,
  }));
  const weeks: Week[] = (Array.isArray(raw.weeks) ? raw.weeks : []).filter(hasId).map((week, index) => ({
    ...week,
    index: typeof week.index === "number" ? week.index : index + 1,
    label: text(week.label) ?? `Semana ${index + 1}`,
    startDate: text(week.startDate) && DAY_KEY.test(week.startDate as string) ? (week.startDate as string) : undefined,
    topicIds: Array.isArray(week.topicIds) ? week.topicIds.filter((id): id is string => typeof id === "string") : [],
  }));
  const bibliography: BibItem[] = (Array.isArray(raw.bibliography) ? raw.bibliography : [])
    .filter(hasId)
    .map((item) => ({ ...item, raw: text(item.raw) ?? "" }));
  return {
    ...raw,
    name: text(raw.name) ?? "",
    semester,
    createdAt,
    updatedAt: text(raw.updatedAt) ?? createdAt,
    topics,
    weeks,
    bibliography,
  };
}

/** A materia derived from the classes that carry its id (oldest class first). */
function virtualMateria(id: string, classes: StudySession[]): Materia {
  const oldest = classes.reduce((a, b) => ((b.classDate ?? "") < (a.classDate ?? "") ? b : a));
  const day = oldest.classDate || localDayKey(oldest.createdAt);
  return {
    id,
    name: oldest.course?.trim() || id,
    semester: currentSemester(day ? dateFromLocalKey(day) : new Date()),
    createdAt: oldest.createdAt,
    updatedAt: oldest.createdAt,
    topics: [],
    weeks: [],
    bibliography: [],
  };
}

function storedMaterias(): Materia[] {
  return getCachedMaterias<Partial<Materia> & { id: string }>()
    .filter((materia) => !materia.deletedAt)
    .map(normalizeMateria);
}

function classesOf(id: string): StudySession[] {
  return getSessions().filter((session) => session.materiaId === id);
}

/** Topic ids that some class of the materia is tagged with (its "Visto" topics). */
export function topicIdsWithClasses(materiaId: string): Set<string> {
  return new Set(classesOf(materiaId).flatMap((session) => session.topicIds ?? []));
}

/**
 * Every materia: stored ones (not deleted) plus a virtual one per class
 * `materiaId` without a stored record ("Sin materia", `""`, is not one).
 * Current semester first, then by name.
 */
export function getMaterias(): Materia[] {
  const list = storedMaterias();
  const known = new Set(list.map((materia) => materia.id));
  const orphans = new Map<string, StudySession[]>();
  for (const session of getSessions()) {
    const id = session.materiaId;
    if (!id || known.has(id)) continue;
    orphans.set(id, [...(orphans.get(id) ?? []), session]);
  }
  for (const [id, classes] of orphans) list.push(virtualMateria(id, classes));

  const now = new Date();
  return list.sort(
    (a, b) =>
      Number(isCurrentSemester(b.semester, now)) - Number(isCurrentSemester(a.semester, now)) ||
      a.name.localeCompare(b.name, "es"),
  );
}

export function getMateria(id: string): Materia | null {
  if (!id) return null;
  return getMaterias().find((materia) => materia.id === id) ?? null;
}

/** Store a materia (insert or replace). Saving a virtual one materializes it under its id. */
export function saveMateria(materia: Materia): void {
  if (!isStored(materia.id)) {
    // Materializing a virtual materia: pin the classes it shows now, so the
    // stored name and semester do not send some of them elsewhere (see
    // `lib/materia-resolve.ts`).
    for (const session of classesOf(materia.id)) patchSession(session.id, { materiaId: materia.id });
  }
  writeMaterias([materia]);
}

/** Rename a materia and its classes' `course` (the display name kept in sync). */
export function renameMateria(id: string, name: string): void {
  const materia = getMateria(id);
  const nextName = name.trim();
  if (!materia || !nextName) return;
  // Read the classes first: once renamed, classes that only carry the old
  // subject text no longer resolve to this materia (`lib/materia-resolve.ts`).
  const classes = classesOf(id);
  saveMateria({ ...materia, name: nextName });
  for (const session of classes) {
    // Write the id too: a virtual id is derived from `course`, which changes here.
    patchSession(session.id, { materiaId: id, course: nextName });
  }
}

/**
 * Delete a materia. Its classes move to "Sin materia" (`materiaId: ""`,
 * `course: ""`, week and topics cleared, placements back to `"ai"`), or are deleted with
 * `deleteClasses`.
 */
export function deleteMateria(id: string, opts: { deleteClasses: boolean }): void {
  if (!id) return;
  for (const session of classesOf(id)) {
    if (opts.deleteClasses) deleteSession(session.id);
    else {
      patchSession(session.id, {
        materiaId: "",
        course: "",
        weekId: undefined,
        topicIds: undefined,
        weekPlacement: "ai",
        topicsPlacement: "ai",
      });
    }
  }
  if (getCachedMaterias().some((materia) => materia.id === id)) removeMateria(id);
}

function isStored(id: string): boolean {
  return getCachedMaterias().some((materia) => materia.id === id && !materia.deletedAt);
}

function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return `m_${crypto.randomUUID()}`;
  return `m_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export type CreateMateriaResult =
  | { ok: true; id: string }
  | { ok: false; error: "empty" }
  | { ok: false; error: "duplicate"; id: string };

/**
 * Create a materia by name and semester. A name is taken only within one
 * semester: the same course retaken in another semester is a new materia.
 * A virtual materia with that name and semester (its classes already carry
 * the subject) is stored under its id, with its classes, instead of appearing
 * twice; one from another semester is left alone with its classes. Anything
 * else gets a fresh `m_<uuid>` id; later classes that carry only the subject
 * text find it by name and semester (`lib/materia-resolve.ts`).
 */
export function createMateria(name: string, semester: Materia["semester"]): CreateMateriaResult {
  const nextName = name.trim().replace(/\s+/g, " ");
  const key = virtualMateriaId(nextName);
  if (!nextName || !key) return { ok: false, error: "empty" };
  const existing = storedMaterias().find(
    (materia) => virtualMateriaId(materia.name) === key && sameSemester(materia.semester, semester),
  );
  if (existing) return { ok: false, error: "duplicate", id: existing.id };

  const half = semester.period === "1" || semester.period === "2" ? `${key}@${semester.year}-${semester.period}` : null;
  const virtual = [key, half]
    .filter((id): id is string => !!id && !isStored(id))
    .map((id) => getMateria(id))
    .find((materia) => materia && sameSemester(materia.semester, semester));
  if (virtual) {
    // Only this semester's classes join it; the virtual group may also hold
    // later ones with the same subject, which keep resolving by their date.
    for (const session of classesOf(virtual.id)) {
      if (session.classDate && semesterContains(semester, dateFromLocalKey(session.classDate))) {
        patchSession(session.id, { materiaId: virtual.id });
      }
    }
    writeMaterias([{ ...virtual, semester }]);
    renameMateria(virtual.id, nextName);
    return { ok: true, id: virtual.id };
  }
  const id = newId();
  const createdAt = new Date().toISOString();
  saveMateria({ id, name: nextName, semester, createdAt, updatedAt: createdAt, topics: [], weeks: [], bibliography: [] });
  return { ok: true, id };
}

function sameSemester(a: Materia["semester"], b: Materia["semester"]): boolean {
  return a.year === b.year && a.period === b.period;
}

/**
 * Place a class by hand ("Mover a…"): materia, week and topics. Placements
 * default to `"user"` (the AI never moves the class again); the caller passes
 * `"ai"` for a part the student did not choose, such as the week of a materia
 * that has no programme yet, so the class can still fall in its date's week.
 */
export function moveClass(
  sessionId: string,
  target: {
    materiaId: string;
    weekId?: string;
    topicIds: string[];
    weekPlacement?: "ai" | "user";
    topicsPlacement?: "ai" | "user";
  },
): void {
  const materia = target.materiaId ? getMateria(target.materiaId) : null;
  patchSession(sessionId, {
    materiaId: target.materiaId,
    ...(materia ? { course: materia.name } : target.materiaId ? {} : { course: "" }),
    weekId: target.weekId || undefined,
    topicIds: target.topicIds,
    weekPlacement: target.weekPlacement ?? "user",
    topicsPlacement: target.topicsPlacement ?? "user",
  });
}

/** Mark a week "No hubo clase" (or undo it). Saving stores a virtual materia. */
export function setWeekNoClass(materiaId: string, weekId: string, noClass: boolean): void {
  const materia = getMateria(materiaId);
  if (!materia) return;
  saveMateria({
    ...materia,
    weeks: materia.weeks.map((week) => {
      if (week.id !== weekId) return week;
      const { noClass: _previous, ...rest } = week;
      return noClass ? { ...rest, noClass: true } : rest;
    }),
  });
}

/**
 * Fold `sourceId` into `targetId`: the target keeps its programme; the
 * source's classes move to it with week and topics cleared and both
 * placements back to `"ai"`; then the source is deleted (tombstoned).
 */
export function mergeMaterias(sourceId: string, targetId: string): void {
  if (!sourceId || sourceId === targetId) return;
  const target = getMateria(targetId);
  if (!target) return;
  for (const session of classesOf(sourceId)) {
    patchSession(session.id, {
      materiaId: target.id,
      course: target.name,
      weekId: undefined,
      topicIds: undefined,
      weekPlacement: "ai",
      topicsPlacement: "ai",
    });
  }
  if (getCachedMaterias().some((materia) => materia.id === sourceId)) removeMateria(sourceId);
}

function itemId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return `${prefix}_${crypto.randomUUID()}`;
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

const titleKey = (title: string) => normalizeKey(title) || title.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * An imported programme (`/api/import-programme`) as `base` with that
 * programme: weeks, topics (in order: each week's, then those in no week)
 * and bibliography get ids and `order`. A week keeps the id of `base`'s week
 * with the same number, and a topic the id of `base`'s topic with the same
 * title, so the classes placed there stay (see {@link replaceProgramme}).
 * Nothing is stored.
 */
export function programmeToMateria(draft: ProgrammeDraft, base: Materia): Materia {
  const weekIds = new Map(base.weeks.map((week) => [week.index, week.id]));
  const free = new Map<string, string>();
  for (const topic of base.topics) {
    const key = titleKey(topic.title);
    if (!free.has(key)) free.set(key, topic.id);
  }
  const topics: Topic[] = [];
  const add = (draftTopic: ProgrammeDraft["topicsWithoutWeek"][number]) => {
    const key = titleKey(draftTopic.title);
    const id = free.get(key) ?? itemId("t");
    free.delete(key);
    topics.push({ id, title: draftTopic.title, ...(draftTopic.unit && { unit: draftTopic.unit }), order: topics.length });
    return id;
  };
  const weeks: Week[] = draft.weeks.map((week) => ({
    id: weekIds.get(week.index) ?? itemId("w"),
    index: week.index,
    label: week.label,
    ...(week.startDate && { startDate: week.startDate }),
    topicIds: week.topics.map(add),
  }));
  draft.topicsWithoutWeek.forEach(add);
  const bibliography: BibItem[] = draft.bibliography.map((item) => ({ id: itemId("b"), ...item }));
  return { ...base, topics, weeks, bibliography };
}

/**
 * Store `next` as its materia's programme, replacing the one it had, and
 * keep its classes consistent: a class keeps its week while that week id
 * still exists, and the topics that still exist. When its week is gone the
 * class leaves it: an AI placement loses week and topics (and stays `"ai"`,
 * to be placed again); a placement made by hand stays `"user"`, outside the
 * programme ("Fuera de programa"), keeping its hand-picked topics that still
 * exist. A class placed by its date only is not touched.
 */
export function replaceProgramme(next: Materia): void {
  const classes = classesOf(next.id);
  saveMateria(next);
  const weekIds = new Set(next.weeks.map((week) => week.id));
  const topicIds = new Set(next.topics.map((topic) => topic.id));
  const existing = (ids: string[] | undefined) => (ids ? ids.filter((id) => topicIds.has(id)) : undefined);
  for (const session of classes) {
    const keptTopics = existing(session.topicIds);
    if (!session.weekId || weekIds.has(session.weekId)) {
      if (keptTopics && keptTopics.length !== session.topicIds!.length) patchSession(session.id, { topicIds: keptTopics });
      continue;
    }
    const byHand = session.topicsPlacement === "user";
    patchSession(session.id, {
      weekId: undefined,
      topicIds: byHand ? keptTopics : undefined,
      weekPlacement: session.weekPlacement === "user" ? "user" : "ai",
      topicsPlacement: byHand ? "user" : "ai",
    });
  }
}

function datedWeeks(materia: Materia): (Week & { startDate: string })[] {
  return materia.weeks
    .filter((week): week is Week & { startDate: string } => typeof week.startDate === "string" && DAY_KEY.test(week.startDate))
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.index - b.index);
}

/** The last dated week that started on or before `classDate`; null when undated or before the first week. */
export function weekForDate(materia: Materia, classDate: string): Week | null {
  if (!classDate) return null;
  let found: Week | null = null;
  for (const week of datedWeeks(materia)) {
    if (week.startDate <= classDate) found = week;
  }
  return found;
}

/**
 * The week a class sits in: its stored `weekId` when that week exists (a
 * stored id of a removed week gives null), else the week of its class date.
 * A class placed by hand without a week (`weekPlacement: "user"`) is outside
 * the programme ("Fuera de programa"), whatever its date.
 */
export function classWeek(
  materia: Materia,
  session: Pick<StudySession, "weekId" | "classDate" | "weekPlacement">,
): Week | null {
  if (session.weekId) return materia.weeks.find((week) => week.id === session.weekId) ?? null;
  if (session.weekPlacement === "user") return null;
  return weekForDate(materia, session.classDate ?? "");
}

/**
 * The chip on a class's header: "Física I · Semana 4" linking to that week on
 * the materia page (`#semana-4`), or just the materia; null in "Sin materia".
 */
export function materiaChip(
  session: Pick<StudySession, "materiaId" | "weekId" | "classDate" | "weekPlacement">,
): { label: string; href: string } | null {
  const materia = session.materiaId ? getMateria(session.materiaId) : null;
  if (!materia) return null;
  const href = `/materias/${encodeURIComponent(materia.id)}`;
  const week = classWeek(materia, session);
  return week
    ? { label: `${materia.name} · Semana ${week.index}`, href: `${href}#semana-${week.index}` }
    : { label: materia.name, href };
}

/**
 * Status of each programme topic on `today` (YYYY-MM-DD):
 * - `visto`: a class of the materia is tagged with it.
 * - Otherwise, by the last week listing it, when that week is dated:
 *   `proximo` while the week has not ended (it ends when the next dated week
 *   starts, or 7 days after its start for the last one); once ended,
 *   `sin-clase` when the week had no class and is not marked `noClass`,
 *   else `pendiente`.
 * - `pendiente` for topics in undated weeks or in no week.
 */
export function topicStatus(
  materia: Materia,
  sessions: StudySession[],
  today: string,
): Record<string, TopicStatus> {
  const classes = sessions.filter(
    (session) => (typeof session.materiaId === "string" ? session.materiaId : virtualMateriaId(session.course ?? "")) === materia.id,
  );
  const seen = new Set(classes.flatMap((session) => session.topicIds ?? []));
  const weekOfClass = (session: StudySession) => session.weekId ?? classWeek(materia, session)?.id;
  const withClass = new Set(classes.map(weekOfClass).filter(Boolean));

  const dated = datedWeeks(materia);
  const endOf = new Map(
    dated.map((week, index) => [week.id, dated[index + 1]?.startDate ?? shiftLocalDay(week.startDate, 7)]),
  );
  const lastWeekOf = new Map<string, Week>();
  for (const week of [...materia.weeks].sort((a, b) => a.index - b.index)) {
    for (const topicId of week.topicIds) lastWeekOf.set(topicId, week);
  }

  const status: Record<string, TopicStatus> = {};
  for (const topic of materia.topics) {
    const week = lastWeekOf.get(topic.id);
    const end = week ? endOf.get(week.id) : undefined;
    if (seen.has(topic.id)) status[topic.id] = "visto";
    else if (!week || !end) status[topic.id] = "pendiente";
    else if (end > today) status[topic.id] = "proximo";
    else status[topic.id] = withClass.has(week.id) || week.noClass ? "pendiente" : "sin-clase";
  }
  return status;
}
