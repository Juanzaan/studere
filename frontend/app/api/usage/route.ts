import { NextResponse } from "next/server";
import { isAIConfigured, isVisionConfigured } from "@/lib/server/ai";
import { requireCaller } from "@/lib/server/http";
import { readUsage } from "@/lib/server/rate-limit";
import { isTranscriptionConfigured } from "@/lib/server/transcribe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What the signed-in user can still do today, and which AI features are on. */
export async function GET(request: Request) {
  const caller = await requireCaller(request);
  if (caller instanceof NextResponse) return caller;

  return NextResponse.json({
    features: {
      ai: isAIConfigured(),
      vision: isVisionConfigured(),
      transcription: isTranscriptionConfigured(),
    },
    usage: await readUsage(caller.userId, caller.ip),
  });
}
