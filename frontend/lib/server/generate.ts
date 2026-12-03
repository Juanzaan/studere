/* eslint-disable @typescript-eslint/no-explicit-any */
import { chatCompletion, maxTokensFor, parseModelJson } from "@/lib/server/ai";
import {
  ENRICH_CONCEPTS_PROMPT,
  ENRICH_QUIZ_PROMPT,
  ENRICH_SUMMARY_PROMPT,
  FALLBACK_SYSTEM,
  OUTPUT_SCHEMA,
  SYSTEM_PROMPT,
  evaluateOutputQuality,
  normalizeOutput,
} from "@/lib/server/study-session-config";

/** ~1 hour of class speech. Longer input costs more than a demo should. */
export const MAX_TRANSCRIPT_LENGTH = 60_000;

export type GenerateInput = {
  transcript: string;
  language?: string;
  summaryFocus?: string;
  generateMore?: boolean;
  existingItems?: unknown;
  target?: string;
};

export function buildUserPrompt(input: GenerateInput): string {
  return [
    "Create the study package for the following class transcript.",
    input.generateMore ? `Focus on generating more items for the "${input.target || "flashcards"}" section only.` : "",
    input.existingItems ? `Avoid duplicating these existing items: ${JSON.stringify(input.existingItems)}` : "",
    input.language && input.language !== "auto" ? `Preferred language: ${input.language}.` : "",
    input.summaryFocus ? `Summary emphasis: ${input.summaryFocus}` : "",
    "Transcript:",
    input.transcript,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Transcript → normalized study pack.
 *
 * The first reply is parsed and normalized; if it does not parse, one retry
 * uses the shorter fallback prompt with the schema inlined. The quality gate
 * then decides whether any section needs a targeted second pass.
 */
export async function generateStudyPack(input: GenerateInput): Promise<any> {
  const userPrompt = buildUserPrompt(input);
  const maxTokens = maxTokensFor(input.transcript, 4000);

  const first = await chatCompletion(
    [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPrompt },
    ],
    { maxTokens, temperature: 0.2, json: true },
  );

  let parsed = parseModelJson<any>(first);
  if (!parsed || typeof parsed !== "object") {
    const fallback = await chatCompletion(
      [
        { role: "system", content: FALLBACK_SYSTEM },
        {
          role: "user",
          content: `Return the study package as JSON using this schema:\n${JSON.stringify(OUTPUT_SCHEMA, null, 2)}\n\nTranscript:\n${input.transcript}`,
        },
      ],
      { maxTokens, temperature: 0.2, json: true },
    );
    parsed = parseModelJson<any>(fallback);
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("Model did not return a parseable study pack");
  }

  return enrichIfNeeded(normalizeOutput(parsed), input.transcript);
}

/**
 * Targeted second pass for the sections the quality gate flagged. Each fix
 * is independent and best-effort: a failed enrichment keeps the original
 * section rather than failing the whole pack.
 */
export async function enrichIfNeeded(output: any, transcript: string): Promise<any> {
  const quality = evaluateOutputQuality(output);
  if (quality.passed) return output;

  const enriched = { ...output };
  const issues: { type: string }[] = quality.issues;
  const has = (...types: string[]) => issues.some((issue) => types.includes(issue.type));

  const tasks: Promise<void>[] = [];

  if (has("summary_too_short", "summary_too_listy")) {
    tasks.push(
      (async () => {
        const prompt = ENRICH_SUMMARY_PROMPT.replace("{summary}", output.summary || "").replace(
          "{transcriptExcerpt}",
          transcript.slice(0, 3000),
        );
        const improved = await chatCompletion([{ role: "user", content: prompt }], {
          maxTokens: 2000,
          temperature: 0.4,
          timeoutMs: 45_000,
        });
        if (improved.length > 200) enriched.summary = improved;
      })(),
    );
  }

  const existingConcepts: any[] = output.keyConcepts || [];
  const neededConcepts = Math.max(0, 6 - existingConcepts.length);
  if (has("concepts_insufficient") && neededConcepts > 0) {
    tasks.push(
      (async () => {
        const prompt = ENRICH_CONCEPTS_PROMPT.replace("{existingConcepts}", JSON.stringify(existingConcepts))
          .replace("{summary}", (output.summary || "").slice(0, 1000))
          .replace("{needed}", String(neededConcepts));
        const raw = await chatCompletion([{ role: "user", content: prompt }], {
          maxTokens: 800,
          temperature: 0.3,
          timeoutMs: 45_000,
        });
        const extra = parseModelJson<any>(raw);
        const list = Array.isArray(extra) ? extra : Array.isArray(extra?.concepts) ? extra.concepts : [];
        const valid = list.filter((c: any) => c && typeof c.term === "string" && typeof c.description === "string");
        if (valid.length > 0) enriched.keyConcepts = [...existingConcepts, ...valid];
      })(),
    );
  }

  const weakQuestions = (output.quiz || [])
    .filter((q: any) => !q.explanation || q.explanation.split(/\s+/).filter(Boolean).length < 20)
    .map((q: any) => ({ question: q.question, correct: q.correct, options: q.options, currentExplanation: q.explanation }));
  if (has("quiz_weak_explanations") && weakQuestions.length > 0) {
    tasks.push(
      (async () => {
        const raw = await chatCompletion(
          [{ role: "user", content: ENRICH_QUIZ_PROMPT.replace("{weakQuestions}", JSON.stringify(weakQuestions)) }],
          { maxTokens: 1000, temperature: 0.3, timeoutMs: 45_000 },
        );
        const parsed = parseModelJson<any>(raw);
        const improvements: any[] = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.questions) ? parsed.questions : [];
        if (improvements.length === 0) return;
        enriched.quiz = (output.quiz || []).map((q: any) => {
          const match = improvements.find((item) => item?.question === q.question);
          return match?.explanation ? { ...q, explanation: match.explanation } : q;
        });
      })(),
    );
  }

  const results = await Promise.allSettled(tasks);
  for (const result of results) {
    if (result.status === "rejected") console.warn("[generate] enrichment step failed", result.reason);
  }
  return enriched;
}
