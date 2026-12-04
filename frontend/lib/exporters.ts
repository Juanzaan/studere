/**
 * Export utilities — convert session content to Markdown and CSV formats.
 *
 * Provides:
 * - {@link sessionToMarkdown}: Full session export as Markdown (summary, concepts,
 *   flashcards, quiz, transcript)
 * - {@link flashcardsToCsv}: Flashcard deck export as CSV (question, answer)
 * - {@link triggerDownload}: Trigger a browser file download from string content
 */

import { segmentTime } from "@/lib/transcript-excerpt";
import { StudySession } from "@/lib/types";

/**
 * Export a session's full content as a Markdown document.
 * Includes: title, course, summary, key concepts, flashcards, quiz, and transcript.
 */
export function sessionToMarkdown(session: StudySession) {
  // Escape characters that would break Markdown structure when content is
  // user/AI-generated (leading #, >, -, |, *, _, backticks, [ ] etc.)
  const esc = (s: string) =>
    s.replace(/([\\`*_\[\]#|])/g, "\\$1")
      .replace(/^(\s*)([>\-+])/gm, "$1\\$2")
      .replace(/\r?\n/g, "\n");
  const escLine = (s: string) => esc(s).replace(/\r?\n/g, "<br>");
  // The summary is already Markdown: keep it, one heading level below "## Resumen".
  const summary = (session.summary || "(Sin resumen)").replace(/^(#{1,5}) /gm, "#$1 ");
  const concepts = session.keyConcepts
    .map((item) => `- **${escLine(item.term)}**: ${escLine(item.description)}`)
    .join("\n");
  const flashcards = session.flashcards
    .map((item, index) => `${index + 1}. ${escLine(item.question)}\n   - ${escLine(item.answer)}`)
    .join("\n");
  const quiz = session.quiz
    .map((item, index) => {
      const options = (item.options || [])
        .map((option, i) => `   - ${String.fromCharCode(97 + i)}) ${escLine(option)}${i === item.correct ? " (correcta)" : ""}`)
        .join("\n");
      const why = item.explanation ? `\n   - Por qué: ${escLine(item.explanation)}` : "";
      return `${index + 1}. ${escLine(item.question)}\n${options}${why}`;
    })
    .join("\n");
  const transcript = session.transcript
    .map((item) => {
      const time = segmentTime(session, item);
      return time ? `- [${time}] ${escLine(item.text)}` : `- ${escLine(item.text)}`;
    })
    .join("\n");

  return `# ${escLine(session.title)}\n\n## Materia\n${escLine(session.course || "Sin materia")}\n\n## Resumen\n${summary}\n\n## Conceptos clave\n${concepts}\n\n## Flashcards\n${flashcards}\n\n## Quiz\n${quiz}\n\n## Transcripción\n${transcript}\n`;
}

/**
 * Export flashcards as CSV for spreadsheets set up in Spanish: a byte order
 * mark so Excel reads the accents, and ";" because "," is the decimal mark
 * in Uruguay and Argentina.
 */
export function flashcardsToCsv(session: StudySession) {
  const cell = (value: string) => `"${value.replaceAll('"', '""')}"`;
  const lines = ["pregunta;respuesta"];
  for (const item of session.flashcards) {
    lines.push(`${cell(item.question)};${cell(item.answer)}`);
  }
  return "\uFEFF" + lines.join("\r\n");
}

/**
 * Trigger a browser file download by creating a temporary blob URL.
 * Works around Safari private-mode issues with Blob URLs.
 */
export function triggerDownload(fileName: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  let url: string;
  try {
    url = URL.createObjectURL(blob);
  } catch {
    console.error('[Export] Failed to create object URL (Safari private mode?)');
    return;
  }
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
