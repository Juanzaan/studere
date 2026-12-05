import { NextResponse } from "next/server";
import {
  chatCompletion,
  isAIConfigured,
  isVisionConfigured,
  parseModelJson,
  routeDeadline,
  type ChatMessage,
} from "@/lib/server/ai";
import { cacheGet, cacheKey, cacheSet } from "@/lib/server/cache";
import { chargeQuota, jsonError, readJson, requireCaller } from "@/lib/server/http";
import { inlineImageBytes } from "@/lib/server/images";
import { MAX_PROGRAMME_IMAGES, MAX_PROGRAMME_IMAGES_BYTES, MAX_PROGRAMME_TEXT, PROGRAMME_PROMPT, validateProgramme, type ProgrammeDraft } from "@/lib/server/programme";

export const runtime = "nodejs";
export const maxDuration = 90;

/**
 * A course programme (text, or up to four photos or scanned PDF pages) read
 * into weeks, topics and bibliography for the review screen. Nothing is
 * stored here: the student saves the reviewed programme in the browser.
 */
export async function POST(request: Request) {
  const caller = await requireCaller(request);
  if (caller instanceof NextResponse) return caller;

  if (!isAIConfigured()) return jsonError(503, "La IA no está configurada en este servidor.");

  const body = await readJson(request);
  if (body instanceof NextResponse) return body;

  const { text, images } = body;
  if ((text === undefined) === (images === undefined)) {
    return jsonError(400, "Mandá el texto del programa o sus fotos.");
  }
  if (text !== undefined) {
    if (typeof text !== "string" || !text.trim()) return jsonError(400, "El programa está vacío.");
    if (text.length > MAX_PROGRAMME_TEXT) {
      return jsonError(400, `El programa puede tener hasta ${MAX_PROGRAMME_TEXT.toLocaleString("es-AR")} caracteres.`);
    }
  } else {
    const sizes = Array.isArray(images) ? images.map(inlineImageBytes) : [];
    if (
      !Array.isArray(images) ||
      images.length === 0 ||
      images.length > MAX_PROGRAMME_IMAGES ||
      sizes.some((size) => size === null) ||
      sizes.reduce<number>((sum, size) => sum + (size ?? 0), 0) > MAX_PROGRAMME_IMAGES_BYTES
    ) {
      return jsonError(400, `Mandá hasta ${MAX_PROGRAMME_IMAGES} fotos JPG, PNG o WEBP, de hasta 2,8 MB entre todas.`);
    }
    if (!isVisionConfigured()) {
      return jsonError(503, "La lectura de fotos no está habilitada en este servidor. Subí el programa en PDF con texto o pegalo.");
    }
  }

  // Keyed by content only: a programme is the same for every student of the
  // course, so the second one to upload it is not charged.
  const key = cacheKey("programme", text ?? images);
  const cached = cacheGet<ProgrammeDraft>(key);
  if (cached) return NextResponse.json({ ...cached, cached: true });

  const refused = await chargeQuota("programme", caller);
  if (refused) return refused;

  const photos = images as string[] | undefined;
  const messages: ChatMessage[] = [
    { role: "system", content: PROGRAMME_PROMPT },
    photos
      ? {
          role: "user",
          content: [
            { type: "text", text: `Read this course programme (${photos.length} ${photos.length === 1 ? "photo" : "photos"}, in order).` },
            ...photos.map((url) => ({ type: "image_url" as const, image_url: { url } })),
          ],
        }
      : { role: "user", content: `Course programme:\n\n${text as string}` },
  ];

  try {
    const raw = await chatCompletion(messages, {
      maxTokens: 6000,
      temperature: 0,
      json: true,
      vision: Boolean(photos),
      timeoutMs: 80_000,
      deadline: routeDeadline(maxDuration),
    });
    const draft = validateProgramme(parseModelJson(raw));
    if (!draft) {
      return jsonError(422, "No encontramos semanas, temas ni bibliografía en el programa.");
    }
    cacheSet(key, draft, 24 * 3600);
    return NextResponse.json({ ...draft, cached: false });
  } catch (error) {
    console.error("[import-programme]", error);
    return jsonError(502, "No se pudo leer el programa. Probá de nuevo en un rato.");
  }
}
