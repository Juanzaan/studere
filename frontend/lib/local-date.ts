/**
 * Calendar days in the student's own time zone. `toISOString()` gives the
 * UTC day, which in Uruguay (UTC-3) moves every evening class to the next day
 * and labels a chart's bars one day early.
 */
export function localDayKey(value: Date | string | number): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** The local day `delta` days from `key` (YYYY-MM-DD). */
export function shiftLocalDay(key: string, delta: number): string {
  const [y, m, d] = key.split("-").map(Number);
  return localDayKey(new Date(y, m - 1, d + delta, 12));
}

/** A YYYY-MM-DD key as a local date at noon, safe to format. */
export function dateFromLocalKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}
