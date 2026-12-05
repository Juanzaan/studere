/**
 * Minimal client for any OpenAI-compatible chat-completions API.
 *
 * The provider is chosen entirely by environment variables, so the same code
 * talks to AgentRouter, DeepSeek, OpenRouter or OpenAI:
 *
 *   AI_BASE_URL   e.g. https://agentrouter.org/v1  (no trailing /chat/completions)
 *   AI_API_KEY    bearer token for that provider
 *   AI_MODEL      e.g. deepseek-v4.1-flash
 *   AI_VISION_MODEL  optional; enables board photos (/api/read-board) and grading photographed answers
 *   AI_JSON_MODE  "off" to stop sending response_format (for providers that reject it)
 *
 * Plain fetch instead of an SDK: four endpoints, one request shape, and no
 * dependency that pins us to a single vendor's client.
 */

export type ChatContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string | ChatContentPart[];
};

export type ChatOptions = {
  maxTokens: number;
  temperature: number;
  /** Ask the provider for a JSON object response. */
  json?: boolean;
  /** Use AI_VISION_MODEL instead of AI_MODEL. */
  vision?: boolean;
  /** Longest a single attempt may take. */
  timeoutMs?: number;
  /**
   * Epoch ms by which the whole call, retries included, must be over. Set it
   * from the route's maxDuration so the platform never kills the function
   * before it can answer with a JSON error.
   */
  deadline?: number;
};

/** A retry needs at least this much time left to be worth starting. */
const MIN_RETRY_MS = 5_000;

/** Deadline for a route: its maxDuration minus a margin to send the reply. */
export function routeDeadline(maxDurationSeconds: number, marginMs = 5_000): number {
  return Date.now() + maxDurationSeconds * 1000 - marginMs;
}

export class AIError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "AIError";
  }
}

function env(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export function isAIConfigured(): boolean {
  return Boolean(env("AI_BASE_URL") && env("AI_API_KEY") && env("AI_MODEL"));
}

export function isVisionConfigured(): boolean {
  return isAIConfigured() && Boolean(env("AI_VISION_MODEL"));
}

export function aiModelName(): string | undefined {
  return env("AI_MODEL");
}

async function postChat(body: Record<string, unknown>, timeoutMs: number): Promise<Response> {
  const baseUrl = env("AI_BASE_URL")!.replace(/\/+$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env("AI_API_KEY")}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new AIError("AI request timed out");
    }
    throw new AIError(error instanceof Error ? error.message : "AI request failed");
  } finally {
    clearTimeout(timer);
  }
}

/**
 * One chat completion. Retries 5xx, 429, network errors and empty replies (up to three
 * attempts in all, never past `options.deadline`); other 4xx are the
 * caller's fault and fail fast. If the provider rejects `response_format`
 * (a 400 some OpenAI-compatible routers return), the call is repeated once
 * without it — the prompts already demand JSON, so parsing still works.
 */
export async function chatCompletion(messages: ChatMessage[], options: ChatOptions): Promise<string> {
  if (!isAIConfigured()) throw new AIError("AI provider is not configured", 503);

  const model = options.vision ? env("AI_VISION_MODEL") : env("AI_MODEL");
  if (!model) throw new AIError("Vision model is not configured", 503);

  const wantJson = Boolean(options.json) && env("AI_JSON_MODE") !== "off";
  const timeoutMs = options.timeoutMs ?? 90_000;

  let maxTokens = options.maxTokens;
  const buildBody = (withJson: boolean) => ({
    model,
    messages,
    max_tokens: maxTokens,
    temperature: options.temperature,
    ...(withJson ? { response_format: { type: "json_object" } } : {}),
  });

  let withJson = wantJson;
  let lastError: AIError | null = null;

  const deadline = options.deadline ?? Infinity;

  for (let attempt = 0; attempt < 3; attempt++) {
    const left = deadline - Date.now();
    if (attempt > 0 && left < MIN_RETRY_MS) break;
    if (left <= 0) throw new AIError("AI request timed out");
    let res: Response;
    try {
      res = await postChat(buildBody(withJson), Math.min(timeoutMs, left));
    } catch (error) {
      lastError = error instanceof AIError ? error : new AIError(String(error));
      continue;
    }

    if (res.ok) {
      const data = await res.json().catch(() => null);
      const choice = data?.choices?.[0];
      const content = choice?.message?.content;
      if (typeof content === "string" && content.trim() !== "") return content.trim();
      // Empty replies happen now and then (the router hiccups), and a
      // thinking model returns nothing when its reasoning used the whole
      // budget. Both are worth another attempt; the second needs more room.
      const reason = typeof choice?.finish_reason === "string" ? choice.finish_reason : "unknown";
      if (reason === "length") maxTokens *= 2;
      lastError = new AIError(`AI returned an empty response (finish_reason: ${reason})`, 502);
      continue;
    }

    const detail = await res.text().catch(() => "");
    lastError = new AIError(`AI provider returned ${res.status}: ${detail.slice(0, 300)}`, res.status);

    if (res.status === 400 && withJson) {
      withJson = false;
      continue;
    }
    if (res.status < 500 && res.status !== 429) throw lastError;
    const backoff = 800 * (attempt + 1);
    if (deadline - Date.now() - backoff < MIN_RETRY_MS) break;
    await new Promise((resolve) => setTimeout(resolve, backoff));
  }

  throw lastError ?? new AIError("AI request failed");
}

/**
 * Parse a JSON value out of a model reply. Models wrap JSON in ```json
 * fences or add a sentence before it often enough that a bare JSON.parse is
 * not good enough; this strips fences and falls back to the outermost
 * {...} or [...] span.
 */
export function parseModelJson<T = unknown>(raw: string): T | null {
  const cleaned = raw.replace(/```(?:json)?/gi, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // fall through
  }
  // Try whichever bracket opens first, so an array of objects is not
  // mistaken for its first element.
  const candidates = (["{", "["] as const)
    .map((open) => ({ open, close: open === "{" ? "}" : "]", start: cleaned.indexOf(open) }))
    .filter((c) => c.start !== -1)
    .sort((a, b) => a.start - b.start);
  for (const { close, start } of candidates) {
    const end = cleaned.lastIndexOf(close);
    if (end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        // try the other bracket type
      }
    }
  }
  return null;
}

/**
 * Output budget scaled to input size (~4 chars per token). Long transcripts
 * need room for a long study pack; short notes should not pay for one.
 */
export function maxTokensFor(input: string, base: number): number {
  const inputTokens = Math.ceil((input?.length ?? 0) / 4);
  if (inputTokens < 500) return Math.min(base, 2000);
  if (inputTokens < 2000) return Math.min(base + 1000, 4000);
  if (inputTokens < 4000) return Math.min(base + 3000, 6000);
  return Math.min(base + 4000, 8000);
}
