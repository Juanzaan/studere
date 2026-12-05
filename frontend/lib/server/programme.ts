import type { ProgrammeDraft, ProgrammeDraftTopic } from "@/lib/materia-types";

export type { ProgrammeDraft } from "@/lib/materia-types";
export { MAX_PROGRAMME_IMAGES, MAX_PROGRAMME_TEXT } from "@/lib/materia-types";

/** Decoded bytes of all the photos together: base64 adds a third, so the body stays under ~4 MB. */
export const MAX_PROGRAMME_IMAGES_BYTES = Math.floor(2.8 * 1024 * 1024);

/** Caps on what one imported programme can hold. */
export const PROGRAMME_LIMITS = { weeks: 30, topicsPerWeek: 12, looseTopics: 60, bibliography: 60, text: 200 } as const;

/**
 * Prompt for `/api/import-programme`. In English for the model; the values
 * it returns are in Spanish, as the course programme is.
 */
export const PROGRAMME_PROMPT = `You read a university course programme (syllabus) and return its structure as JSON.

The input is the programme's text (it may come from a PDF or a CSV) or photos of it. Return ONLY a JSON object, no prose, with this shape:
{
  "weeks": [{ "index": 1, "label": "Semana 1", "startDate": "YYYY-MM-DD", "topics": [{ "title": "...", "unit": "..." }] }],
  "topicsWithoutWeek": [{ "title": "...", "unit": "..." }],
  "bibliography": [{ "raw": "...", "author": "...", "title": "...", "year": "..." }]
}

Rules:
- Write every value in Spanish, keeping the wording of the programme (do not translate names of books or authors).
- "weeks": one entry per week or class of the schedule (cronograma), in order, with "index" starting at 1 and increasing. "label" is the week's own name if it has one (for example "Unidad 2: Dinámica"), otherwise "Semana N".
- "startDate" only when the programme gives the date the week starts, as YYYY-MM-DD. Never invent or compute dates; omit the field when unsure. If only a day and month are given and the year is clear from the programme, use that year.
- "topics": the topics of that week, short (a few words each), at most 12 per week. "unit" is the unit or module the topic belongs to (for example "Unidad 1"), when the programme groups topics in units; omit it otherwise.
- When the programme lists units and topics but no schedule by week, return "weeks": [] and put every topic in "topicsWithoutWeek", in order, with its "unit".
- "bibliography": every book, article or text listed, with "raw" as written; add "author", "title" and "year" only when they are clear.
- Leave out evaluation rules, attendance, office hours, contact details and names of teachers or students.
- If the input is not a course programme, return {"weeks": [], "topicsWithoutWeek": [], "bibliography": []}.`;

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A YYYY-MM-DD string that is a real calendar day, or undefined. */
function dayKey(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const match = value.trim().match(DAY_KEY);
  if (!match) return undefined;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return undefined;
  return match[0];
}

/** Trimmed, whitespace-collapsed and cut to the string cap; "" when not text. */
function text(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) value = String(value);
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, PROGRAMME_LIMITS.text);
}

function topic(value: unknown): ProgrammeDraftTopic | null {
  const raw = typeof value === "string" ? { title: value } : value;
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const title = text(record.title);
  if (!title) return null;
  const unit = text(record.unit);
  return unit ? { title, unit } : { title };
}

function topics(value: unknown, cap: number): ProgrammeDraftTopic[] {
  if (!Array.isArray(value)) return [];
  return value.map(topic).filter((t): t is ProgrammeDraftTopic => t !== null).slice(0, cap);
}

function book(value: unknown): ProgrammeDraft["bibliography"][number] | null {
  const raw = typeof value === "string" ? { raw: value } : value;
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const author = text(record.author);
  const title = text(record.title);
  const year = text(record.year);
  const full = text(record.raw) || text([author, title, year].filter(Boolean).join(", "));
  if (!full) return null;
  return { raw: full, ...(author && { author }), ...(title && { title }), ...(year && { year }) };
}

/**
 * Check and cap a model reply for a programme: at most 30 weeks with strictly
 * increasing indexes (a week without one follows the previous; one that goes
 * back is dropped), 12 topics per week, 60 bibliography items, strings of up
 * to 200 characters; start dates that are not a real YYYY-MM-DD day are
 * dropped. Null when the reply is not an object or holds nothing usable.
 */
export function validateProgramme(raw: unknown): ProgrammeDraft | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;

  const weeks: ProgrammeDraft["weeks"] = [];
  let last = 0;
  for (const value of Array.isArray(record.weeks) ? record.weeks : []) {
    if (weeks.length >= PROGRAMME_LIMITS.weeks) break;
    if (!value || typeof value !== "object") continue;
    const week = value as Record<string, unknown>;
    const given = typeof week.index === "number" ? week.index : Number.parseInt(text(week.index), 10);
    const index = Number.isInteger(given) && given > 0 ? given : last + 1;
    if (index <= last) continue;
    last = index;
    const startDate = dayKey(week.startDate);
    weeks.push({
      index,
      label: text(week.label) || `Semana ${index}`,
      ...(startDate && { startDate }),
      topics: topics(week.topics, PROGRAMME_LIMITS.topicsPerWeek),
    });
  }

  const topicsWithoutWeek = topics(record.topicsWithoutWeek, PROGRAMME_LIMITS.looseTopics);
  const bibliography = (Array.isArray(record.bibliography) ? record.bibliography : [])
    .map(book)
    .filter((b): b is ProgrammeDraft["bibliography"][number] => b !== null)
    .slice(0, PROGRAMME_LIMITS.bibliography);

  if (weeks.length === 0 && topicsWithoutWeek.length === 0 && bibliography.length === 0) return null;
  return { weeks, topicsWithoutWeek, bibliography };
}
