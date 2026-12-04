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
