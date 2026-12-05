/**
 * Local study session generator — creates complete study packages without AI.
 *
 * Builds sessions from {@link SessionDraftInput} by:
 * - Generating a plausible transcript from notes/input
 * - Extracting key concepts via word frequency analysis
 * - Creating flashcards, quiz questions, action items, mind maps, and insights
 * - Producing a fallback transcript when no notes are provided
 *
 * Used as the local generation path (without an AI provider). The AI generation
 * path in `api.ts` replaces these outputs when available.
 */

import { localDayKey } from "@/lib/local-date";
import { splitSentences, talkedAboutFrom } from "@/lib/sentences";
import { SessionDraftInput, StudySession } from "@/lib/types";
import { createActionItems, createInsights, createMindMap, createWelcomeChat } from "@/lib/session-utils";

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

const stopWords = new Set([
  "de",
  "la",
  "el",
  "los",
  "las",
  "un",
  "una",
  "unos",
  "unas",
  "y",
  "o",
  "que",
  "en",
  "con",
  "para",
  "por",
  "del",
  "al",
  "se",
  "es",
  "como",
  "más",
  "mas",
  "muy",
  "esta",
  "este",
  "estos",
  "estas",
  "desde",
  "sobre",
  "entre",
  "también",
  "donde",
  "porque",
  "cuando",
  "hacia",
  "cada",
  "durante",
  "antes",
  "después",
  "their",
  "with",
  "from",
  "into",
  "about"
]);

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildFallbackTranscript(title: string, course: string, fileName?: string) {
  return [
    `En esta sesión de ${course || "estudio general"} se presentó el tema central ${title}, conectándolo con los objetivos de la materia y con situaciones prácticas que el estudiante debe reconocer en clase y en evaluación.`,
    `Se repasaron definiciones, relaciones entre conceptos y posibles errores frecuentes al interpretar el material, con énfasis en entender por qué cada idea importa y cuándo conviene aplicarla.`,
    `La discusión retomó ejemplos, comparaciones y una secuencia de razonamiento útil para estudiar después. También se marcaron puntos que conviene revisar antes del próximo examen o trabajo práctico.`,
    `El archivo ${fileName || "subido por el usuario"} quedó asociado a una sesión que sirve como base para generar resumen, conceptos clave, preguntas de práctica y tarjetas de memoria reutilizables.`
  ].join(" ");
}


function formatTimestamp(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/**
 * The transcript as blocks. With timed segments from a transcription, short
 * segments are joined into blocks of about 20 s and each block keeps the
 * real start time. Without timing (pasted text, notes) blocks are sentences
 * with no time: an invented minute would be cited as if it were real.
 * Speech-to-text does not tell speakers apart, so no speaker is set.
 */
function buildTranscript(text: string, segments?: { start: number; text: string }[]) {
  if (segments && segments.length > 0) {
    const blocks: { start: number; text: string }[] = [];
    for (const seg of segments) {
      const last = blocks[blocks.length - 1];
      if (last && seg.start - last.start < 20 && last.text.length < 280) last.text += ` ${seg.text}`;
      else blocks.push({ start: seg.start, text: seg.text });
    }
    return blocks.map((block, index) => ({
      id: `seg-${index + 1}`,
      speaker: "",
      timestamp: formatTimestamp(Math.floor(block.start)),
      text: block.text.trim(),
    }));
  }
  return splitSentences(text)
    // Text read from a board photo is Markdown; the transcript shows plain lines.
    .map((sentence) => sentence
      .replace(/^(#{1,6}|[-*+>]|\d+\.)\s+/, "")
      // Inline emphasis and code marks would show as raw asterisks.
      .replace(/(\*\*|__)(.+?)\1/g, "$2")
      .replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\w)/g, "$1$2")
      .replace(/`([^`]+)`/g, "$1")
      .trim())
    .filter(Boolean)
    .map((sentence, index) => ({
      id: `seg-${index + 1}`,
      speaker: "",
      timestamp: "",
      text: sentence,
    }));
}

function generateSummary(sentences: string[]): string {
  return sentences.slice(0, 4).map((sentence) => {
    if (sentence.length <= 160) {
      return sentence;
    }
    return `${sentence.slice(0, 157).trim()}...`;
  }).join("\n\n");
}

function extractConcepts(sentences: string[]) {
  const frequency = new Map<string, number>();

  for (const sentence of sentences) {
    const words = sentence
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .match(/[a-z0-9]{4,}/g);

    if (!words) {
      continue;
    }

    for (const word of words) {
      if (stopWords.has(word)) {
        continue;
      }

      frequency.set(word, (frequency.get(word) ?? 0) + 1);
    }
  }

  const ranked = [...frequency.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([term], index) => ({
      term: term.charAt(0).toUpperCase() + term.slice(1),
      description: sentences[index % sentences.length] || `Concepto relevante dentro de la sesión sobre ${term}.`
    }));

  return ranked.length > 0
    ? ranked
    : [
        {
          term: "Repaso",
          description: "La sesión contiene material útil para consolidar conceptos clave y preparar evaluación."
        }
      ];
}

/**
 * Generate flashcard candidates from concepts and transcript sentences.
 * Uses template patterns (definition, importance, application) per concept
 * and comprehension templates per sentence. Deduplicates against existing questions.
 *
 * @param concepts - Extracted key concepts with descriptions
 * @param sentences - Transcript sentences to draw from
 * @param excludeQuestions - Set of existing question strings to avoid duplicates
 * @param sentenceOffset - Starting index offset for sentence iteration
 * @returns Array of {question, answer} card objects, max 18
 */
export function generateFlashcards(
  concepts: ReturnType<typeof extractConcepts>,
  sentences: string[] = [],
  excludeQuestions?: Set<string>,
  sentenceOffset = 0,
) {
  const cards: Array<{ question: string; answer: string }> = [];
  const excluded = excludeQuestions ?? new Set<string>();

  // From concepts: definition + importance + application
  const conceptTemplates = [
    (c: { term: string; description: string }) => ({
      question: `¿Qué significa ${c.term.toLowerCase()} en esta sesión?`,
      answer: c.description,
    }),
    (c: { term: string; description: string }) => ({
      question: `¿Por qué es importante ${c.term.toLowerCase()}?`,
      answer: `Es un concepto clave porque: ${c.description}`,
    }),
    (c: { term: string; description: string }) => ({
      question: `¿Cómo aplicarías ${c.term.toLowerCase()} en un caso práctico?`,
      answer: `Se aplica entendiendo que: ${c.description}`,
    }),
  ];

  for (const concept of concepts) {
    for (const tpl of conceptTemplates) {
      const card = tpl(concept);
      if (!excluded.has(card.question)) cards.push(card);
    }
  }

  // From transcript sentences: comprehension questions
  const usedSentences = new Set<number>();
  const templateQ = [
    (s: string) => ({ question: `Explicá con tus palabras: "${s.length > 80 ? s.slice(0, 77) + "..." : s}"`, answer: s }),
    (s: string) => ({ question: `¿Qué quiere decir este fragmento? "${s.length > 80 ? s.slice(0, 77) + "..." : s}"`, answer: s }),
    (s: string) => ({ question: `Completa el concepto: "${s.slice(0, Math.floor(s.length * 0.4))}..."`, answer: s }),
    (s: string) => ({ question: `Relaciona este punto con el tema central: "${s.length > 80 ? s.slice(0, 77) + "..." : s}"`, answer: s }),
    (s: string) => ({ question: `¿Qué consecuencia tiene lo siguiente? "${s.length > 80 ? s.slice(0, 77) + "..." : s}"`, answer: s }),
  ];

  const startIdx = sentenceOffset % Math.max(sentences.length, 1);
  for (let j = 0; j < sentences.length && cards.length < 18; j++) {
    const i = (startIdx + j) % sentences.length;
    const sentence = sentences[i];
    if (sentence.length < 30 || usedSentences.has(i)) continue;
    usedSentences.add(i);
    const template = templateQ[(i + sentenceOffset) % templateQ.length];
    const card = template(sentence);
    if (!excluded.has(card.question)) cards.push(card);
  }

  return cards.slice(0, 18);
}

function generateQuiz(summary: string, concepts: ReturnType<typeof extractConcepts>, sentences: string[] = []) {
  const items: Array<{ question: string; options: string[]; correct: number; explanation: string }> = [];

  // Main idea question
  const summaryParas = summary.split(/\n\n+/).filter(Boolean);
  if (summaryParas[0]) {
    items.push({
      question: "¿Cuál fue la idea principal de la clase o sesión?",
      options: [
        summaryParas[0].slice(0, 120),
        "No se discutió ningún tema central",
        "Solo se hicieron preguntas sin respuesta",
        "El tema fue exclusivamente administrativo",
      ],
      correct: 0,
      explanation: summaryParas[0],
    });
  }

  // Concept-based questions
  for (const concept of concepts.slice(0, 4)) {
    items.push({
      question: `¿Qué describe mejor el concepto de ${concept.term.toLowerCase()}?`,
      options: [
        concept.description.slice(0, 120),
        "Un tema no relacionado con la sesión",
        "Una técnica obsoleta sin uso actual",
        "Un concepto exclusivo de otra materia",
      ],
      correct: 0,
      explanation: concept.description,
    });
  }

  // Comprehension from transcript sentences
  for (let i = 0; i < sentences.length && items.length < 12; i++) {
    if (sentences[i].length < 35) continue;
    items.push({
      question: `¿Qué se explicó en este fragmento? "${sentences[i].length > 90 ? sentences[i].slice(0, 87) + "..." : sentences[i]}"`,
      options: [
        sentences[i].slice(0, 120),
        "Nada relevante para el tema",
        "Una opinión personal sin fundamento",
        "Un error del profesor",
      ],
      correct: 0,
      explanation: sentences[i],
    });
  }

  return items.slice(0, 12);
}

/**
 * Create a complete {@link StudySession} from draft input.
 *
 * Generates transcript, summary, concepts, flashcards, quiz, action items,
 * mind map, insights, and welcome chat message. All fields are derived
 * locally without AI.
 *
 * @param input - Draft input (title, course, notes, fileName, fileType, etc.)
 * @returns A fully populated StudySession ready for storage
 */
export function createStudySession(input: SessionDraftInput): StudySession {
  const hasSource = Boolean(input.notes?.trim() || input.segments?.some((segment) => segment.text?.trim()));
  const baseText = input.notes?.trim() || buildFallbackTranscript(input.title, input.course, input.fileName);
  const timed = Boolean(input.segments?.length);
  const transcript = buildTranscript(baseText, input.segments);
  const sentences = transcript.map((item) => item.text);
  const summary = generateSummary(sentences);
  const keyConcepts = extractConcepts(sentences);
  const flashcards = generateFlashcards(keyConcepts, sentences);
  const quiz = generateQuiz(summary, keyConcepts, sentences);
  const wordCount = baseText.split(/\s+/).filter(Boolean).length;
  // A timed transcript knows how long the class was; otherwise a spoken-pace estimate.
  const lastStart = input.segments?.length ? input.segments[input.segments.length - 1].start : 0;
  const estimatedDurationMinutes = timed
    ? Math.max(1, Math.ceil(lastStart / 60))
    : Math.max(1, Math.round(wordCount / 110));
  const kind = input.fileType?.startsWith("video") ? "video" : input.fileType?.startsWith("audio") ? "audio" : "text";

  // Date.now() alone can collide (same title + same ms → upsert silently
  // overwrites the previous session, losing its content). Add a random suffix.
  const id = `${slugify(input.title || "sesion")}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const baseSession = {
    id,
    title: input.title,
    course: input.course,
    createdAt: new Date().toISOString(),
    starred: false,
    sourceFileName: input.fileName || "Sin archivo",
    sourceFileType: input.fileType || "text/plain",
    sourceKind: kind,
    templateId: input.templateId || "class-summary",
    sourceUrl: input.sourceUrl,
    transcript,
    transcriptTimed: timed,
    summary,
    keyConcepts,
    flashcards,
    quiz,
    stats: {
      wordCount,
      segmentCount: transcript.length,
      estimatedDurationMinutes
    },
    studyMetrics: {
      completionRate: 0,
      quizAccuracy: 0,
      reviewCount: 0
    }
  } satisfies Pick<
    StudySession,
    | "id"
    | "title"
    | "course"
    | "createdAt"
    | "starred"
    | "sourceFileName"
    | "sourceFileType"
    | "sourceKind"
    | "templateId"
    | "sourceUrl"
    | "transcript"
    | "transcriptTimed"
    | "summary"
    | "keyConcepts"
    | "flashcards"
    | "quiz"
    | "stats"
    | "studyMetrics"
  >;

  return {
    ...baseSession,
    // Placement: written as given (`""` is "Sin materia"); left out only for
    // callers that send no materia, whose subject text is resolved on read.
    ...(typeof input.materiaId === "string" ? { materiaId: input.materiaId } : {}),
    classDate: input.classDate && DAY_KEY.test(input.classDate) ? input.classDate : localDayKey(baseSession.createdAt),
    ...(input.weekId ? { weekId: input.weekId } : {}),
    weekPlacement: input.weekPlacement === "user" ? "user" : "ai",
    // The composers offer no topic picking: the generate call places them.
    topicsPlacement: "ai",
    // Only from real material: with no notes and no transcript the summary
    // is the invented fallback, which says nothing about the class.
    talkedAbout: hasSource ? talkedAboutFrom(summary) : "",
    actionItems: createActionItems(baseSession),
    mindMap: createMindMap(baseSession),
    bookmarks: [],
    comments: [],
    insights: createInsights(baseSession),
    chatHistory: createWelcomeChat(baseSession)
  };
}
