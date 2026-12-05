import { NextResponse } from "next/server";
import { chatCompletion, isAIConfigured, isVisionConfigured, maxTokensFor, parseModelJson, type ChatMessage, routeDeadline } from "@/lib/server/ai";
import { chargeQuota, jsonError, readJson, requireCaller } from "@/lib/server/http";
import { EVALUATE_EXERCISE_PROMPT } from "@/lib/server/prompts";
import { normalizeGrade } from "@/lib/server/grade";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_TEXT = 20_000;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const IMAGE_DATA_URL = /^data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/;

export async function POST(request: Request) {
  const caller = await requireCaller(request);
  if (caller instanceof NextResponse) return caller;

  if (!isAIConfigured()) return jsonError(503, "La IA no está configurada en este servidor.");

  const body = await readJson(request);
  if (body instanceof NextResponse) return body;

  const { exercise, studentAnswer, answerType } = body;
  if (typeof exercise !== "string" || exercise.length === 0 || exercise.length > MAX_TEXT) {
    return jsonError(400, "Falta el enunciado del ejercicio.");
  }
  if (typeof studentAnswer !== "string" || studentAnswer.length === 0) {
    return jsonError(400, "Falta la respuesta.");
  }

  const isImage = answerType === "image";
  if (isImage) {
    if (!isVisionConfigured()) {
      return jsonError(503, "La corrección de fotos no está habilitada en esta demo. Escribí la respuesta como texto.");
    }
    // Only inline data URLs: a remote URL would make the provider fetch an
    // arbitrary address on our behalf.
    const match = studentAnswer.match(IMAGE_DATA_URL);
    if (!match || Math.floor((match[2].length * 3) / 4) > MAX_IMAGE_BYTES) {
      return jsonError(400, "La imagen tiene que ser PNG, JPG, WEBP o GIF de hasta 3 MB.");
    }
  } else if (studentAnswer.length > MAX_TEXT) {
    return jsonError(400, "La respuesta es demasiado larga.");
  }

  const refused = await chargeQuota("evaluate", caller);
  if (refused) return refused;

  const rawContext = body.context;
  const context = (typeof rawContext === "string" ? rawContext : JSON.stringify(rawContext ?? "")).slice(0, 4000) || "N/A";

  const messages: ChatMessage[] = [{ role: "system", content: EVALUATE_EXERCISE_PROMPT }];
  messages.push(
    isImage
      ? {
          role: "user",
          content: [
            {
              type: "text",
              text: `Exercise: ${exercise}\n\nSession context: ${context}\n\nThe student submitted a photo of their handwritten answer (shown below). Evaluate it.`,
            },
            { type: "image_url", image_url: { url: studentAnswer } },
          ],
        }
      : {
          role: "user",
          content: `Exercise: ${exercise}\n\nSession context: ${context}\n\nStudent's answer:\n${studentAnswer}\n\nEvaluate the answer.`,
        },
  );

  try {
    const raw = await chatCompletion(messages, {
      maxTokens: maxTokensFor(exercise + (isImage ? "" : studentAnswer), 1500),
      temperature: 0.3,
      json: true,
      vision: isImage,
      timeoutMs: 50_000,
      deadline: routeDeadline(maxDuration),
    });
    const parsed = parseModelJson<{ grade?: unknown; explanation?: unknown }>(raw);
    const explanation =
      typeof parsed?.explanation === "string" && parsed.explanation.trim() ? parsed.explanation : parsed ? "Sin explicación disponible." : raw;
    return NextResponse.json({ grade: normalizeGrade(parsed?.grade), explanation });
  } catch (error) {
    console.error("[evaluate-exercise]", error);
    return jsonError(502, "No se pudo corregir la respuesta. Probá de nuevo en un rato.");
  }
}
