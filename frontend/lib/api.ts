import type { Concept, Flashcard, QuizItem, ActionItem, MindMapNode, SessionInsight, ExerciseFeedback } from "@/lib/types";
import { photoToDataUrl } from "@/lib/image-downscale";
import { chunkAudioFile } from "@/lib/audio-chunker";
import { BACKEND_URL } from "@/lib/constants";
import type { ProgrammeDraft } from "@/lib/materia-types";
import type { ProgrammeInput } from "@/lib/programme-input";
import type { PlacementTopic } from "@/lib/topic-placement";

/**
 * API client for the app's own AI route handlers (app/api/*).
 *
 * Provides:
 * - {@link transcribeAudio}: Audio transcription, chunked in the browser
 * - {@link generateStudySession}: AI study package generation (summary, concepts,
 *   flashcards, quiz, mind map)
 * - {@link evaluateExercise}: Exercise grading with AI feedback
 * - {@link sendStudeChat}: Contextual AI tutor chat
 * - {@link importProgramme}: A course programme read into weeks and topics
 */

// ---------------------------------------------------------------------------
// Audio transcription (Whisper) — handles large files via chunking
// ---------------------------------------------------------------------------

/** Result from a Whisper transcription request. */
export type TranscriptionResult = {
  /** Transcribed text content */
  text: string;
  /** Detected language code (e.g. "es", "en") */
  language: string;
  /** Duration in seconds, or null if not available */
  duration: number | null;
  /**
   * Speech segments with their start in seconds from the beginning of the
   * whole recording. Empty when the provider returns no timing.
   */
  segments: { start: number; text: string }[];
};

/**
 * Fetch with a hard timeout via AbortController.
 * Prevents the UI from hanging forever when the backend stalls or the
 * network degrades. Timeouts are set above the backend's own timeouts.
 */
async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("La solicitud tardó demasiado. Verificá tu conexión e intentá de nuevo.");
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Build auth headers for the backend.
 * The backend verifies the Clerk session token (Bearer) on every AI endpoint.
 */
function authHeaders(token?: string): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/**
 * Options for the audio transcription pipeline.
 */
export type TranscribeAudioOptions = {
  /** Clerk session token — sent as "Authorization: Bearer" alongside the session cookie */
  token?: string;
  /** Waits before each retry of a part, in ms (tests shorten them). */
  retryDelays?: number[];
};

/** Dispatched on `window` when an AI request is refused because the trial ended. */
export const PLAN_REQUIRED_EVENT = "studere:plan-required";

/** A 402 from the API means the free trial is over: the app shell offers the plan page. */
function flagPlanRequired(status: number, body: unknown) {
  if (status !== 402 || typeof window === "undefined") return;
  const code = (body as { code?: unknown } | null)?.code;
  if (code === "plan_required") window.dispatchEvent(new Event(PLAN_REQUIRED_EVENT));
}

/** A failure worth trying again: the connection dropped, or the server hiccuped. */
class RetryableError extends Error {}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Resolve once the browser is back online, or after `maxMs` either way. */
function untilOnline(maxMs: number): Promise<void> {
  if (typeof navigator === "undefined" || navigator.onLine !== false) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => { clearTimeout(timer); window.removeEventListener("online", done); resolve(); };
    const timer = setTimeout(done, maxMs);
    window.addEventListener("online", done);
  });
}

/**
 * Run `attempt`, and on a dropped connection or a server hiccup try again
 * (waiting for the network to come back when the browser is offline). One
 * bad moment on a bus should not throw away a class already half uploaded.
 */
export async function withRetry<T>(
  attempt: () => Promise<T>,
  onRetry?: (tryNumber: number) => void,
  delays: number[] = [1500, 4000, 9000],
): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await attempt();
    } catch (error) {
      const retryable = error instanceof RetryableError || error instanceof TypeError;
      if (!retryable || i >= delays.length) {
        throw error instanceof RetryableError ? new Error(error.message) : error;
      }
      onRetry?.(i + 1);
      await untilOnline(120_000);
      await sleep(delays[i]);
    }
  }
}

async function transcribeChunk(file: File, language?: string, token?: string): Promise<TranscriptionResult> {
  const form = new FormData();
  form.append("file", file, file.name || "audio.wav");
  form.append("language", language || "auto");

  let res: Response;
  try {
    res = await fetchWithTimeout(
      `${BACKEND_URL}/api/transcribe-audio`,
      { method: "POST", headers: authHeaders(token), body: form },
      70000, // server-side transcription timeout is 55 s
    );
  } catch (error) {
    // A timeout or a dropped connection: the same part can simply go again.
    throw new RetryableError(error instanceof Error ? error.message : "Se cortó la conexión.");
  }

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    flagPlanRequired(res.status, body);
    const errorMsg = body?.error || 'Error desconocido del servidor';
    const message = `Error al transcribir audio: ${errorMsg}`;
    // Gateway hiccups pass; a refused file or a spent quota does not.
    if ([500, 502, 504].includes(res.status)) throw new RetryableError(message);
    throw new Error(message);
  }

  let data: Partial<TranscriptionResult>;
  try {
    data = await res.json();
  } catch {
    throw new Error('Invalid response from server — expected JSON');
  }
  return {
    text: typeof data.text === "string" ? data.text : "",
    language: typeof data.language === "string" ? data.language : "unknown",
    duration: typeof data.duration === "number" ? data.duration : null,
    segments: Array.isArray(data.segments) ? data.segments : [],
  };
}

/**
 * Transcribe an audio/video file.
 *
 * The file is decoded in the browser and re-encoded in parts (Opus where the
 * browser can, WAV otherwise; see audio-chunker.ts), each small enough for a
 * serverless request body. Parts are transcribed in order and concatenated;
 * a part that fails on the network is retried on its own. Small files are
 * sent as they are.
 *
 * @param file - Audio/video file to transcribe
 * @param language - Optional language hint (e.g. "es", "en")
 * @param onProgress - Progress callback (called with status messages)
 * @param options - Optional Clerk token
 * @returns TranscriptionResult with text, detected language, and duration
 */
export async function transcribeAudio(
  file: File,
  language?: string,
  onProgress?: (message: string) => void,
  options?: TranscribeAudioOptions,
): Promise<TranscriptionResult> {
  onProgress?.("Preparando audio...");
  const chunks = await chunkAudioFile(file, onProgress);

  const retryNote = (part: string) => (n: number) =>
    onProgress?.(`Hubo un corte de conexión. Reintentando ${part} (${n} de 3)...`);

  if (chunks.length === 1) {
    onProgress?.("Transcribiendo audio...");
    return withRetry(() => transcribeChunk(chunks[0].file, language, options?.token), retryNote("el audio"), options?.retryDelays);
  }

  const texts: string[] = [];
  const segments: TranscriptionResult["segments"] = [];
  let detectedLanguage = "unknown";
  let duration = 0;

  for (const chunk of chunks) {
    onProgress?.(`Transcribiendo parte ${chunk.index + 1} de ${chunk.total}...`);
    const result = await withRetry(
      () => transcribeChunk(chunk.file, language, options?.token),
      retryNote(`la parte ${chunk.index + 1}`),
      options?.retryDelays,
    );
    texts.push(result.text);
    // Each chunk's times start at 0: shift them to the chunk's place in the class.
    for (const seg of result.segments) segments.push({ start: seg.start + chunk.startSec, text: seg.text });
    if (result.language && result.language !== "unknown") detectedLanguage = result.language;
    duration += result.duration ?? 0;
  }

  return { text: texts.join(" "), language: detectedLanguage, duration: duration || null, segments };
}

/**
 * Read a photo of the whiteboard (or of handwritten notes) into Markdown
 * text. The photo is downscaled in the browser first.
 *
 * @param file - Image file (JPG, PNG, WEBP; phones convert HEIC on upload)
 * @param token - Optional Clerk session token
 * @returns The board's text as Markdown
 */
export async function readBoardPhoto(file: File, token?: string): Promise<string> {
  const image = await photoToDataUrl(file);
  const res = await fetchWithTimeout(
    `${BACKEND_URL}/api/read-board`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ image }),
    },
    70000, // server-side vision timeout is 50 s
  );
  const body = await res.json().catch(() => null);
  if (!res.ok) flagPlanRequired(res.status, body);
  if (!res.ok) throw new Error(body?.error || "No se pudo leer la foto.");
  if (typeof body?.text !== "string" || !body.text.trim()) throw new Error("La foto no devolvió texto.");
  return body.text;
}

/** Error from {@link importProgramme}, with the HTTP status (0 when the request did not get an answer). */
export class ProgrammeImportError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ProgrammeImportError";
  }
}

/**
 * Read a course programme (its text, or up to four downscaled photos or
 * scanned pages from `lib/programme-input.ts`) into weeks, topics and
 * bibliography. Nothing is stored: the caller shows it for review.
 *
 * @throws {ProgrammeImportError} with the server's message and status
 */
export async function importProgramme(input: ProgrammeInput, token?: string): Promise<ProgrammeDraft> {
  let res: Response;
  try {
    res = await fetchWithTimeout(
      `${BACKEND_URL}/api/import-programme`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders(token) },
        body: JSON.stringify(input),
      },
      100000, // the route stops by its 90 s maxDuration
    );
  } catch (error) {
    throw new ProgrammeImportError(error instanceof Error ? error.message : "No se pudo leer el programa.", 0);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    flagPlanRequired(res.status, body);
    throw new ProgrammeImportError(body?.error || "No se pudo leer el programa.", res.status);
  }
  if (!body || !Array.isArray(body.weeks) || !Array.isArray(body.topicsWithoutWeek) || !Array.isArray(body.bibliography)) {
    throw new ProgrammeImportError("El programa no volvió en el formato esperado.", 502);
  }
  return { weeks: body.weeks, topicsWithoutWeek: body.topicsWithoutWeek, bibliography: body.bibliography };
}

/**
 * Complete AI-generated study package returned by {@link generateStudySession}.
 */
export type AIStudyPackage = {
  summary: string;
  keyConcepts: Concept[];
  flashcards: Flashcard[];
  quiz: QuizItem[];
  mindMap: MindMapNode;
  actionItems: ActionItem[];
  insights: SessionInsight[];
  detectedAssets?: Array<{ type: string; description: string; suggestedFormat?: string }>;
  /** Ids of the topics sent that the class covered (at most 2); only when topics were sent. Merge with `applyTopicPlacement`. */
  topicIds?: string[];
  /** Number of the week the class belongs to; only when `pickWeek` was sent. */
  weekIndex?: number;
};

/** Request body for the study session generation endpoint. */
export type GenerateStudySessionRequest = {
  transcript: string;
  language?: string;
  summaryFocus?: string;
  generateMore?: boolean;
  existingItems?: unknown;
  extras?: Record<string, unknown>;
  /** Programme topics for placement (see `topicPlacementRequest`): at most 80, titles up to 200 characters. */
  topics?: PlacementTopic[];
  /** Ask the model for the week too (undated weeks, week not placed by hand). */
  pickWeek?: boolean;
};

/**
 * Generate a complete AI study package (summary, concepts, flashcards, quiz,
 * mind map, action items, insights) from a transcript.
 *
 * @param request - Transcript and generation options
 * @param token - Optional Clerk session token (sent as Bearer for backend auth)
 * @returns AIStudyPackage with all generated materials
 * @throws If the server returns an error or unparseable response
 */
export async function generateStudySession(
  request: GenerateStudySessionRequest,
  token?: string,
): Promise<AIStudyPackage> {
  const res = await fetchWithTimeout(
    `${BACKEND_URL}/api/generate-study-session`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify(request),
    },
    130000, // the route itself stops by its 120 s maxDuration
  );

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    flagPlanRequired(res.status, body);
    const errorMsg = body?.error || 'Error desconocido del servidor';
    throw new Error(`Error al generar sesión de estudio: ${errorMsg}`);
  }

  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error('Invalid response from server — expected JSON');
  }
  const output = data.output;

  if (!output || typeof output === "string") {
    throw new Error("AI returned an unparseable response. Please try again.");
  }

  return {
    summary: Array.isArray(output.summary) ? output.summary.join("\n\n") : (typeof output.summary === "string" ? output.summary : ""),
    keyConcepts: Array.isArray(output.keyConcepts) ? output.keyConcepts : [],
    flashcards: Array.isArray(output.flashcards) ? output.flashcards : [],
    quiz: Array.isArray(output.quiz) ? output.quiz : [],
    mindMap: output.mindMap ?? { id: "root", label: "Session", children: [] },
    actionItems: Array.isArray(output.actionItems) ? output.actionItems : [],
    insights: Array.isArray(output.insights) ? output.insights : [],
    detectedAssets: Array.isArray(output.detectedAssets) ? output.detectedAssets : [],
    ...(Array.isArray(output.topicIds) ? { topicIds: output.topicIds.filter((id: unknown): id is string => typeof id === "string") } : {}),
    ...(typeof output.weekIndex === "number" ? { weekIndex: output.weekIndex } : {}),
  };
}

// ---------------------------------------------------------------------------
// Exercise evaluation (Stude AI corrects student answers)
// ---------------------------------------------------------------------------
/** Request body for the exercise evaluation endpoint. */
export type EvaluateExerciseRequest = {
  exercise: string;
  studentAnswer: string;
  answerType?: "text" | "image";
  context?: string;
};

/**
 * Submit a student's answer to an exercise for AI evaluation.
 * Supports text and image (base64) answers.
 *
 * @param request - Exercise details and student answer
 * @param token - Optional Clerk session token (sent as Bearer for backend auth)
 * @returns ExerciseFeedback with grade and explanation
 */
export async function evaluateExercise(
  request: EvaluateExerciseRequest,
  token?: string,
): Promise<ExerciseFeedback> {
  const res = await fetchWithTimeout(
    `${BACKEND_URL}/api/evaluate-exercise`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify(request),
    },
    90000, // backend eval timeout is 60 s
  );

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    flagPlanRequired(res.status, body);
    const errorMsg = body?.error || 'Error desconocido del servidor';
    throw new Error(`Error al evaluar ejercicio: ${errorMsg}`);
  }

  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error('Invalid response from server — expected JSON');
  }
  return {
    grade: data.grade || "partial",
    explanation: data.explanation || "Sin explicación disponible.",
    receivedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Stude Chat (real AI conversation)
// ---------------------------------------------------------------------------
/** Request body for the Stude AI chat endpoint. */
export type StudeChatRequest = {
  message: string;
  /** The signed-in user's Clerk user ID (used to isolate server-side cache) */
  userId?: string;
  sessionContext?: {
    title?: string;
    course?: string;
    summary?: string;
    concepts?: Array<{ term: string; description: string }>;
    transcriptSnippet?: string;
    /** The snippet's [mm:ss] times are real minutes of the recording. */
    transcriptTimed?: boolean;
  };
  chatHistory?: Array<{ role: string; content: string }>;
};

/**
 * Send a message to the Stude AI tutor with session context.
 * The AI responds with contextual help based on the session's content.
 *
 * @param request - Message, optional user ID, session context, and optional chat history
 * @param token - Optional Clerk session token (sent as Bearer for backend auth)
 * @returns The AI's reply text
 */
export async function sendStudeChat(
  request: StudeChatRequest,
  token?: string,
): Promise<string> {
  const res = await fetchWithTimeout(
    `${BACKEND_URL}/api/stude-chat`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify(request),
    },
    90000, // backend chat timeout is 60 s
  );

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    flagPlanRequired(res.status, body);
    const errorMsg = body?.error || 'Error desconocido del servidor';
    throw new Error(`Error en chat con Stude: ${errorMsg}`);
  }

  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error('Invalid response from server — expected JSON');
  }
  return data.reply || "No pude generar una respuesta.";
}
