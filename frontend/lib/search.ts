/**
 * Search that ignores case and accents: "arboles" finds "árboles" and
 * "ALGEBRA" finds "Álgebra Lineal".
 */
export function foldText(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** True when every word of the query appears somewhere in the fields. */
export function matchesQuery(fields: Array<string | undefined | null>, query: string): boolean {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = foldText(fields.filter(Boolean).join(" \n "));
  return words.every((word) => haystack.includes(word));
}
