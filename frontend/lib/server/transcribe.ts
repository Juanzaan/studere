/**
 * Speech-to-text through any OpenAI-compatible /audio/transcriptions API
 * (Groq, OpenAI, a local whisper server...). Configured separately from the
 * chat model because most chat gateways do not serve Whisper:
 *
 *   TRANSCRIBE_BASE_URL   e.g. https://api.groq.com/openai/v1
 *   TRANSCRIBE_API_KEY
 *   TRANSCRIBE_MODEL      e.g. whisper-large-v3-turbo
 *
 * Without them the endpoint answers 503 and the UI offers pasting text.
 */

function env(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export function isTranscriptionConfigured(): boolean {
  return Boolean(env("TRANSCRIBE_BASE_URL") && env("TRANSCRIBE_API_KEY") && env("TRANSCRIBE_MODEL"));
}

/** A stretch of speech, `start` in seconds from the beginning of the audio sent. */
export type TimedSegment = { start: number; text: string };

export type Transcription = { text: string; language: string; duration: number | null; segments: TimedSegment[] };

const MAX_SEGMENTS = 2000;

/** Whisper-style `segments` ({ start, text }) when the provider returns them; [] otherwise. */
export function readSegments(raw: unknown): TimedSegment[] {
  if (!Array.isArray(raw)) return [];
  const out: TimedSegment[] = [];
  for (const item of raw.slice(0, MAX_SEGMENTS)) {
    const start = Number(item?.start);
    const text = typeof item?.text === "string" ? item.text.trim() : "";
    if (Number.isFinite(start) && start >= 0 && text) out.push({ start: Math.round(start * 10) / 10, text: text.slice(0, 2000) });
  }
  return out;
}

export async function transcribe(audio: Blob, fileName: string, language?: string): Promise<Transcription> {
  const form = new FormData();
  form.append("file", audio, fileName);
  form.append("model", env("TRANSCRIBE_MODEL")!);
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "segment");
  if (language && language !== "auto") form.append("language", language.split("-")[0]);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 55_000);
  try {
    const res = await fetch(`${env("TRANSCRIBE_BASE_URL")!.replace(/\/+$/, "")}/audio/transcriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env("TRANSCRIBE_API_KEY")}` },
      body: form,
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Transcription provider returned ${res.status}: ${detail.slice(0, 300)}`);
    }
    const data = await res.json();
    return {
      text: typeof data.text === "string" ? data.text.trim() : "",
      language: typeof data.language === "string" ? data.language : language || "unknown",
      duration: typeof data.duration === "number" ? data.duration : null,
      segments: readSegments(data.segments),
    };
  } finally {
    clearTimeout(timer);
  }
}
