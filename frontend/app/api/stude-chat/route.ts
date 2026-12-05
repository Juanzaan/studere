import { NextResponse } from "next/server";
import { chatCompletion, isAIConfigured, maxTokensFor, type ChatMessage, routeDeadline } from "@/lib/server/ai";
import { cacheGet, cacheKey, cacheSet } from "@/lib/server/cache";
import { chargeQuota, jsonError, readJson, requireCaller } from "@/lib/server/http";
import { STUDE_CHAT_PROMPT } from "@/lib/server/prompts";
import { buildContextBlock, type SessionContext } from "@/lib/server/chat-context";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_MESSAGE_LENGTH = 4000;
const MAX_HISTORY = 20;
const HISTORY_CHAR_BUDGET = 12_000;

export async function POST(request: Request) {
  const caller = await requireCaller(request);
  if (caller instanceof NextResponse) return caller;

  if (!isAIConfigured()) return jsonError(503, "La IA no está configurada en este servidor.");

  const body = await readJson(request);
  if (body instanceof NextResponse) return body;

  const message = body.message;
  if (typeof message !== "string" || message.trim().length === 0) return jsonError(400, "Falta el mensaje.");
  if (message.length > MAX_MESSAGE_LENGTH) return jsonError(400, `El mensaje puede tener hasta ${MAX_MESSAGE_LENGTH} caracteres.`);

  const contextBlock = buildContextBlock(body.sessionContext as SessionContext | undefined);

  const history: ChatMessage[] = [];
  if (Array.isArray(body.chatHistory)) {
    let used = 0;
    for (const entry of body.chatHistory.slice(-MAX_HISTORY)) {
      if ((entry?.role !== "user" && entry?.role !== "assistant") || typeof entry.content !== "string") continue;
      const remaining = HISTORY_CHAR_BUDGET - used;
      if (remaining <= 0) break;
      const content = entry.content.slice(0, Math.min(remaining, MAX_MESSAGE_LENGTH));
      history.push({ role: entry.role, content });
      used += content.length;
    }
  }

  // The cache key carries the user ID (one student's reply is never served
  // to another) and the conversation so far: "dame otro ejemplo" after a
  // different exchange is a different question.
  const key = cacheKey("chat", caller.userId, message.toLowerCase().trim(), contextBlock, JSON.stringify(history));
  const cached = cacheGet<string>(key);
  if (cached) return NextResponse.json({ reply: cached, cached: true });

  const refused = await chargeQuota("chat", caller);
  if (refused) return refused;

  const messages: ChatMessage[] = [
    {
      role: "system",
      content: contextBlock
        ? `${STUDE_CHAT_PROMPT}\n\n--- SESSION CONTEXT ---\n${contextBlock}\n--- END CONTEXT ---`
        : STUDE_CHAT_PROMPT,
    },
  ];

  messages.push(...history, { role: "user", content: message });

  try {
    const reply = await chatCompletion(messages, {
      maxTokens: maxTokensFor(message, 1500),
      temperature: 0.4,
      timeoutMs: 50_000,
      deadline: routeDeadline(maxDuration),
    });
    cacheSet(key, reply, 3600);
    return NextResponse.json({ reply, cached: false });
  } catch (error) {
    console.error("[stude-chat]", error);
    return jsonError(502, "Stude no pudo responder ahora. Probá de nuevo en un rato.");
  }
}
