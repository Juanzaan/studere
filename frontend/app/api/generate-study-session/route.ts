import { NextResponse } from "next/server";
import { isAIConfigured, routeDeadline } from "@/lib/server/ai";
import { cacheGet, cacheKey, cacheSet } from "@/lib/server/cache";
import { MAX_TRANSCRIPT_LENGTH, generateStudyPack, readPlacementTopics } from "@/lib/server/generate";
import { chargeQuota, jsonError, readJson, requireCaller } from "@/lib/server/http";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  const caller = await requireCaller(request);
  if (caller instanceof NextResponse) return caller;

  if (!isAIConfigured()) return jsonError(503, "La IA no está configurada en este servidor.");

  const body = await readJson(request);
  if (body instanceof NextResponse) return body;

  const transcript = body.transcript;
  if (typeof transcript !== "string" || transcript.trim().length === 0) {
    return jsonError(400, "Falta el texto de la clase.");
  }
  if (transcript.length > MAX_TRANSCRIPT_LENGTH) {
    return jsonError(
      400,
      `En la demo el texto puede tener hasta ${MAX_TRANSCRIPT_LENGTH.toLocaleString("es-AR")} caracteres (más o menos una hora de clase).`,
    );
  }

  const language = typeof body.language === "string" ? body.language : "auto";
  if (language.length > 50) return jsonError(400, "Idioma inválido.");

  const summaryFocus = typeof body.summaryFocus === "string" ? body.summaryFocus.slice(0, 500) : undefined;
  const generateMore = Boolean(body.generateMore);
  const extras = body.extras && typeof body.extras === "object" ? (body.extras as Record<string, unknown>) : {};
  const target = typeof extras.target === "string" ? extras.target.slice(0, 40) : undefined;
  const existingItems = body.existingItems ?? null;
  if (JSON.stringify(existingItems).length > 20_000) return jsonError(400, "Demasiados elementos existentes.");

  const topics = readPlacementTopics(body.topics);
  if (topics === null) return jsonError(400, "La lista de temas no es válida.");
  const pickWeek = topics.length > 0 && body.pickWeek === true;

  // The topics and pickWeek shape the reply (ids come from the list sent), so
  // they are part of the key: another programme must not get these ids.
  const key = cacheKey("generate", transcript, language, generateMore, target, existingItems, summaryFocus, topics, pickWeek);
  const cached = cacheGet<unknown>(key);
  if (cached) return NextResponse.json({ output: cached, cached: true });

  const refused = await chargeQuota("generate", caller);
  if (refused) return refused;

  try {
    const output = await generateStudyPack({ transcript, language, summaryFocus, generateMore, existingItems, target, topics, pickWeek, deadline: routeDeadline(maxDuration) });
    cacheSet(key, output, 2 * 3600);
    return NextResponse.json({ output, cached: false });
  } catch (error) {
    console.error("[generate-study-session]", error);
    return jsonError(502, "No se pudo generar el material. Probá de nuevo en un rato.");
  }
}
