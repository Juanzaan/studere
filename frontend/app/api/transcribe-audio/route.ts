import { NextResponse } from "next/server";
import { cacheGet, cacheKey, cacheSet } from "@/lib/server/cache";
import { chargeQuota, jsonError, requireCaller } from "@/lib/server/http";
import { isTranscriptionConfigured, transcribe, type Transcription } from "@/lib/server/transcribe";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Serverless request bodies cap out around 4.5 MB; the client sends ~100 s WAV chunks well under this. */
const MAX_CHUNK_BYTES = 4 * 1024 * 1024;
const LANGUAGE = /^(auto|[a-z]{2,8}(-[A-Za-z0-9]{2,8})*)$/;

export async function POST(request: Request) {
  const caller = await requireCaller(request);
  if (caller instanceof NextResponse) return caller;

  if (!isTranscriptionConfigured()) {
    return jsonError(503, "La transcripción de audio no está habilitada en esta demo. Pegá el texto o los apuntes de la clase.");
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError(400, "Se esperaba un archivo de audio.");
  }

  const file = form.get("file");
  if (!(file instanceof Blob) || file.size < 100) return jsonError(400, "El audio está vacío.");
  if (file.size > MAX_CHUNK_BYTES) return jsonError(413, "Cada parte de audio puede pesar hasta 4 MB.");

  const language = String(form.get("language") ?? "auto");
  if (!LANGUAGE.test(language)) return jsonError(400, "Idioma inválido.");

  const fileName = file instanceof File && file.name ? file.name.slice(0, 120) : "audio.wav";
  const bytes = Buffer.from(await file.arrayBuffer());
  const key = cacheKey("transcribe", bytes.toString("base64"), language);
  const cached = cacheGet<Transcription>(key);
  if (cached) return NextResponse.json({ ...cached, cached: true });

  const refused = await chargeQuota("transcribe", caller);
  if (refused) return refused;

  try {
    const result = await transcribe(new Blob([bytes], { type: file.type || "audio/wav" }), fileName, language);
    cacheSet(key, result, 24 * 3600);
    return NextResponse.json({ ...result, cached: false });
  } catch (error) {
    console.error("[transcribe-audio]", error);
    return jsonError(502, "No se pudo transcribir el audio. Probá de nuevo en un rato.");
  }
}
