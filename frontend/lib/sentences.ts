/**
 * Sentence boundaries for class notes in Spanish. A period after a common
 * abbreviation ("art. 1245", "inc. 2", "Dra. Pérez", "ej. la ley") or before
 * a number does not end a sentence: law and math notes are full of them.
 */
const ABBREVIATIONS = "arts?|incs?|nros?|núms?|n\\.º|ej|etc|págs?|caps?|lit|dra?|sra?|srta|prof|lic|ing|cf|vs|aprox|art\\. \\d+ inc";
const BOUNDARY = new RegExp(
  `(?<=[.!?])(?<!(?:^|[\\s(])(?:${ABBREVIATIONS})\\.)\\s+(?=[^\\d\\s])|\\n+`,
  "iu"
);

export function splitSentences(text: string): string[] {
  return text
    .split(new RegExp(BOUNDARY.source, "giu"))
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

export function firstSentence(value: string): string {
  return splitSentences(value)[0] || value.trim();
}

/** Longest "de qué se habló" line kept on a class. */
export const TALKED_ABOUT_MAX = 140;

/**
 * A class's short "de qué se habló": the first sentence of its summary, as
 * plain text (markdown headings, tables, code and quotes skipped; bullets and
 * emphasis dropped), at most {@link TALKED_ABOUT_MAX} characters, cut on a
 * word with "…". Empty when the summary has no prose.
 */
export function talkedAboutFrom(summary: string): string {
  if (typeof summary !== "string") return "";
  let inCode = false;
  const lines: string[] = [];
  for (const raw of summary.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("```")) {
      inCode = !inCode;
      continue;
    }
    if (inCode || !line || line.startsWith("#") || line.startsWith("|") || /^[-*_]{3,}$/.test(line)) continue;
    lines.push(
      line
        .replace(/^>\s*/, "")
        .replace(/^(?:[-*+]|\d+[.)])\s+/, "")
        .replace(/\*\*|__|`/g, "")
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
        .trim(),
    );
  }
  const sentence = firstSentence(lines.filter(Boolean).join("\n"));
  if (sentence.length <= TALKED_ABOUT_MAX) return sentence;
  const cut = sentence.slice(0, TALKED_ABOUT_MAX - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > TALKED_ABOUT_MAX / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, "")}…`;
}
