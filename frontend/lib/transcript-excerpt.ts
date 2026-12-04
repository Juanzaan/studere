/**
 * Transcript helpers shared by the transcript panel, exporters, the local
 * tutor and the context sent to Stude. Times are only used when the session
 * says they are real (`transcriptTimed`), so nothing cites an invented minute.
 */
import type { StudySession, TranscriptSegment } from "@/lib/types";

/** "12:34" or "1:02:03" to seconds; null when it is not a time. */
export function timestampSeconds(ts: string): number | null {
  const m = /^(?:(\d+):)?(\d{1,3}):(\d{2})$/.exec(ts.trim());
  if (!m) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/** The minute to show for a segment, or "" when the session has no real times. */
export function segmentTime(session: Pick<StudySession, "transcriptTimed">, segment: TranscriptSegment): string {
  return session.transcriptTimed && timestampSeconds(segment.timestamp) !== null ? segment.timestamp : "";
}

/** One transcript line: "[12:34] text" when timed, the text alone otherwise. */
export function segmentLine(session: Pick<StudySession, "transcriptTimed">, segment: TranscriptSegment): string {
  const time = segmentTime(session, segment);
  return time ? `[${time}] ${segment.text}` : segment.text;
}

const STOPWORDS = new Set("para pero como cuando donde porque sobre entre desde hasta este esta esto estos estas that this with from what which have your about there".split(" "));

function terms(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 3 && !STOPWORDS.has(w));
}

/**
 * The part of the transcript that bears on a question, within a character
 * budget, in class order. Segments are scored by the question's words; the
 * class opening fills the rest when few match, so Stude always has context.
 */
export function buildTranscriptExcerpt(
  session: Pick<StudySession, "transcript" | "transcriptTimed">,
  question: string,
  budget = 3500,
): string {
  const segments = session.transcript.filter((s) => s.text.trim());
  if (segments.length === 0) return "";
  const wanted = new Set(terms(question));
  const scored = segments.map((segment, index) => {
    const words = terms(segment.text);
    const hits = words.reduce((n, w) => n + (wanted.has(w) ? 1 : 0), 0);
    return { index, hits };
  });

  const picked = new Set<number>();
  let used = 0;
  const take = (index: number) => {
    if (picked.has(index)) return true;
    const length = segmentLine(session, segments[index]).length + 1;
    if (used + length > budget) return false;
    picked.add(index);
    used += length;
    return true;
  };

  for (const { index } of scored.filter((s) => s.hits > 0).sort((a, b) => b.hits - a.hits)) {
    if (!take(index)) break;
    // The line after a match often finishes the thought.
    if (index + 1 < segments.length) take(index + 1);
  }
  for (let i = 0; i < segments.length && used < budget; i++) if (!take(i)) break;

  return [...picked].sort((a, b) => a - b).map((i) => segmentLine(session, segments[i])).join("\n");
}

/** Event the minute chips fire; the session page opens the transcript there. */
export const SEEK_EVENT = "studere:seek";
export type SeekDetail = { seconds: number };

/**
 * Turn "[12:34]" citations into links "#t=754" the Markdown renderer draws as
 * chips. Only for timed sessions, and only for times the transcript has, so a
 * time the model made up stays plain text instead of a link to nowhere.
 */
export function linkMinuteCitations(text: string, session: Pick<StudySession, "transcript" | "transcriptTimed">): string {
  if (!session.transcriptTimed) return text;
  const known = new Set(session.transcript.map((s) => timestampSeconds(s.timestamp)).filter((n): n is number => n !== null));
  const last = Math.max(...known, 0);
  return text.replace(/\[((?:\d+:)?\d{1,3}:\d{2})\](?!\()/g, (match, ts: string) => {
    const seconds = timestampSeconds(ts);
    // Blocks start every ~20 s, so a cited time inside the class is accepted.
    if (seconds === null || seconds > last + 60) return match;
    return `[${ts}](#t=${seconds})`;
  });
}
