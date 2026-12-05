/**
 * Which materia a class belongs to when it carries only its subject text (no
 * stored `materiaId`). The normalizer derives `course:<folded subject>`
 * ({@link virtualMateriaId}); that is right until a student has two stored
 * materias with the same name (a course retaken in another semester) or
 * renames the one stored under the derived id. Then the subject alone points
 * at the wrong one, so `getSessions()` resolves it here by the class's own
 * semester (from its `classDate`).
 */

import { dateFromLocalKey } from "@/lib/local-date";
import { virtualMateriaId, type Materia, type SemesterPeriod } from "@/lib/materia-types";

const PERIODS: SemesterPeriod[] = ["1", "2", "anual", "verano"];
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Whether a date falls in a semester: January to July is the first, August
 * to December the second, `anual` is the whole year and `verano` January and
 * February (the southern-hemisphere summer, as in Uruguay).
 */
export function semesterContains(semester: Materia["semester"], date: Date): boolean {
  if (semester.year !== date.getFullYear()) return false;
  if (semester.period === "anual") return true;
  if (semester.period === "verano") return date.getMonth() <= 1;
  return semester.period === (date.getMonth() <= 6 ? "1" : "2");
}

type StoredLike = { id: string; name?: unknown; semester?: unknown; deletedAt?: unknown };

function validSemester(value: unknown): Materia["semester"] | null {
  if (!value || typeof value !== "object") return null;
  const { year, period } = value as { year?: unknown; period?: unknown };
  return typeof year === "number" && PERIODS.includes(period as SemesterPeriod)
    ? { year, period: period as SemesterPeriod }
    : null;
}

/**
 * Build the resolver for the stored materias (raw records, as cached). For a
 * class with subject X and class day D it returns:
 * 1. the stored materia named X (folded) whose semester contains D;
 * 2. else the derived id `course:<x>`, when no stored materia holds it, or the
 *    one holding it is named X and contains D (the usual case, unchanged);
 * 3. else (the derived id belongs to a renamed materia or to another
 *    semester's) a virtual materia for X in D's semester, `course:<x>@<year>-<1|2>`.
 */
export function materiaResolver(stored: StoredLike[]): (course: string, classDate: string) => string {
  const live = stored
    .filter((m) => !m.deletedAt)
    .map((m) => ({ id: m.id, key: virtualMateriaId(typeof m.name === "string" ? m.name : ""), semester: validSemester(m.semester) }));
  const byName = new Map<string, typeof live>();
  for (const m of live) byName.set(m.key, [...(byName.get(m.key) ?? []), m]);
  const byId = new Map(live.map((m) => [m.id, m]));

  return (course, classDate) => {
    const key = virtualMateriaId(course);
    if (!key) return "";
    const day = DAY_KEY.test(classDate) ? dateFromLocalKey(classDate) : null;
    if (!day) return key;
    const hit = (byName.get(key) ?? []).find((m) => m.semester && semesterContains(m.semester, day));
    if (hit) return hit.id;
    const holder = byId.get(key);
    if (!holder) return key;
    return `${key}@${day.getFullYear()}-${day.getMonth() <= 6 ? "1" : "2"}`;
  };
}
