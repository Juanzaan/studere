import { describe, expect, it } from "vitest";
import { splitSentences, firstSentence } from "@/lib/sentences";
import { friendlyError } from "@/lib/friendly-error";
import { flashcardsToCsv, sessionToMarkdown } from "@/lib/exporters";
import type { StudySession } from "@/lib/types";

describe("splitSentences", () => {
  it("keeps article and clause abbreviations inside the sentence", () => {
    expect(splitSentences("Según el art. 1245 del CC, el pago extingue. Ver inc. 2 también.")).toEqual([
      "Según el art. 1245 del CC, el pago extingue.",
      "Ver inc. 2 también.",
    ]);
  });
  it("does not split titles or decimals", () => {
    expect(splitSentences("La Dra. Pérez dio 3.5 puntos. Fin.")).toEqual(["La Dra. Pérez dio 3.5 puntos.", "Fin."]);
  });
  it("firstSentence returns the first full sentence", () => {
    expect(firstSentence("Ver arts. 12 y 13. Después.")).toBe("Ver arts. 12 y 13.");
  });
});

describe("friendlyError", () => {
  it("translates browser network errors", () => {
    expect(friendlyError(new TypeError("Failed to fetch"))).toMatch(/conectar/);
  });
  it("translates image decode errors", () => {
    expect(friendlyError(new Error("The source image could not be decoded."))).toMatch(/imagen/);
  });
  it("keeps the app's own Spanish messages", () => {
    expect(friendlyError(new Error("El audio dura 31 min"))).toBe("El audio dura 31 min.");
  });
});

describe("exports", () => {
  const session = {
    title: "Obligaciones",
    course: "Civil",
    summary: "## Pago\n\nEl **pago** extingue.\n\n| A | B |\n|---|---|\n| 1 | 2 |",
    keyConcepts: [],
    flashcards: [{ question: "¿Qué es, \"pago\"?", answer: "Cumplimiento" }],
    quiz: [{ question: "¿Extingue?", options: ["Sí", "No", "A veces"], correct: 0, explanation: "Por el art. 1448." }],
    transcript: [],
  } as unknown as StudySession;

  it("keeps the summary Markdown and lists quiz options", () => {
    const md = sessionToMarkdown(session);
    expect(md).toContain("### Pago");
    expect(md).toContain("El **pago** extingue.");
    expect(md).toContain("| A | B |");
    expect(md).toContain("a) Sí (correcta)");
    expect(md).toContain("c) A veces");
  });

  it("writes a CSV Excel reads in Spanish", () => {
    const csv = flashcardsToCsv(session);
    expect(csv.startsWith("﻿pregunta;respuesta")).toBe(true);
    expect(csv).toContain('"¿Qué es, ""pago""?";"Cumplimiento"');
  });
});
