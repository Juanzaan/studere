import { NextResponse } from "next/server";
import { chatCompletion, isVisionConfigured } from "@/lib/server/ai";
import { cacheGet, cacheKey, cacheSet } from "@/lib/server/cache";
import { chargeQuota, jsonError, readJson, requireCaller } from "@/lib/server/http";
import { READ_BOARD_PROMPT } from "@/lib/server/prompts";

export const runtime = "nodejs";
export const maxDuration = 60;

/** The browser downscales photos to ~1600 px JPEG first, which lands well under this. */
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const IMAGE_DATA_URL = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

/** A photo of the board (or of notes) as Markdown text for the study pack. */
export async function POST(request: Request) {
  const caller = await requireCaller(request);
  if (caller instanceof NextResponse) return caller;

  if (!isVisionConfigured()) {
    return jsonError(503, "La lectura de fotos no está habilitada en este servidor. Pegá el texto del pizarrón en Notas.");
  }

  const body = await readJson(request);
  if (body instanceof NextResponse) return body;

  // Only inline data URLs: a remote URL would make the provider fetch an
  // arbitrary address on our behalf.
  const image = body.image;
  const match = typeof image === "string" ? image.match(IMAGE_DATA_URL) : null;
  if (!match || Math.floor((match[2].length * 3) / 4) > MAX_IMAGE_BYTES) {
    return jsonError(400, "La foto tiene que ser JPG, PNG o WEBP de hasta 3 MB.");
  }

  const key = cacheKey("board", match[2]);
  const cached = cacheGet<string>(key);
  if (cached) return NextResponse.json({ text: cached, cached: true });

  const refused = await chargeQuota("board", caller);
  if (refused) return refused;

  try {
    const raw = await chatCompletion(
      [
        { role: "system", content: READ_BOARD_PROMPT },
        {
          role: "user",
          content: [
            { type: "text", text: "Transcribe this photo." },
            { type: "image_url", image_url: { url: image as string } },
          ],
        },
      ],
      { maxTokens: 3000, temperature: 0, vision: true, timeoutMs: 50_000 },
    );
    if (raw.trim() === "NO_CONTENT") {
      return jsonError(422, "No encontramos texto de clase en la foto. Probá con una foto más cerca y con luz.");
    }
    cacheSet(key, raw, 24 * 3600);
    return NextResponse.json({ text: raw, cached: false });
  } catch (error) {
    console.error("[read-board]", error);
    return jsonError(502, "No se pudo leer la foto. Probá de nuevo en un rato.");
  }
}
