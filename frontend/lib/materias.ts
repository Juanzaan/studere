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
  type SemesterPeriod,
  type Topic,
  type TopicStatus,
  type Week,
} from "@/lib/materia-types";
import { deleteSession, getCachedMaterias, getSessions, patchSession, removeMateria, writeMaterias } from "@/lib/storage";
import type { StudySession } from "@/lib/types";

export { MATERIAS_UPDATED_EVENT } from "@/lib/storage";
export { virtualMateriaId } from "@/lib/materia-types";
export type { BibItem, Materia, Topic, TopicStatus, Week } from "@/lib/materia-types";

const PERIODS: SemesterPeriod[] = ["1", "2", "anual", "verano"];
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** The semester a date falls in: January to July is the first, August to December the second. */
export function currentSemester(now: Date = new Date()): Materia["semester"] {
  return { year: now.getFullYear(), period: now.getMonth() <= 6 ? "1" : "2" };
}

function sameSemester(a: Materia["semester"], b: Materia["semester"]): boolean {
  return a.year === b.year && a.period === b.period;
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

  const current = currentSemester();
  return list.sort(
    (a, b) =>
      Number(sameSemester(b.semester, current)) - Number(sameSemester(a.semester, current)) ||
      a.name.localeCompare(b.name, "es"),
  );
}

export function getMateria(id: string): Materia | null {
  if (!id) return null;
  return getMaterias().find((materia) => materia.id === id) ?? null;
}

/** Store a materia (insert or replace). Saving a virtual one materializes it under its id. */
export function saveMateria(materia: Materia): void {
  writeMaterias([materia]);
}

/** Rename a materia and its classes' `course` (the display name kept in sync). */
export function renameMateria(id: string, name: string): void {
  const materia = getMateria(id);
  const nextName = name.trim();
  if (!materia || !nextName) return;
  saveMateria({ ...materia, name: nextName });
  for (const session of classesOf(id)) {
    // Write the id too: a virtual id is derived from `course`, which changes here.
    patchSession(session.id, { materiaId: id, course: nextName });
  }
}

/**
 * Delete a materia. Its classes move to "Sin materia" (`materiaId: ""`,
 * `course: ""`, week and topics cleared), or are deleted with
 * `deleteClasses`.
 */
export function deleteMateria(id: string, opts: { deleteClasses: boolean }): void {
  if (!id) return;
  for (const session of classesOf(id)) {
    if (opts.deleteClasses) deleteSession(session.id);
    else patchSession(session.id, { materiaId: "", course: "", weekId: undefined, topicIds: undefined });
  }
  if (getCachedMaterias().some((materia) => materia.id === id)) removeMateria(id);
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
  const weekOfClass = (session: StudySession) => session.weekId ?? weekForDate(materia, session.classDate ?? "")?.id;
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
