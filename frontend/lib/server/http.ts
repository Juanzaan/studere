import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { consumeQuota, quotaMessage, type UsageKind } from "@/lib/server/rate-limit";
import { getPlan, planAllowsAI, PLAN_REQUIRED } from "@/lib/server/billing";

export function jsonError(status: number, error: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error, ...extra }, { status });
}

/**
 * Client IP as reported by the platform proxy. On Vercel the first
 * x-forwarded-for entry is set by the edge and cannot be spoofed by the
 * client; elsewhere it is best-effort, which is why the user ID is the
 * primary quota key and the IP is only the second.
 */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

type Caller = { userId: string; ip: string };

/** Resolve the signed-in Clerk user, or a 401 response. */
export async function requireCaller(request: Request): Promise<Caller | NextResponse> {
  const { userId } = await auth();
  if (!userId) return jsonError(401, "Iniciá sesión para usar las funciones de IA.");
  return { userId, ip: clientIp(request) };
}

/** Check the plan and charge the quota, or return the 402/429 response to send instead. */
export async function chargeQuota(
  kind: UsageKind,
  caller: Caller,
  units = 1,
): Promise<NextResponse | null> {
  // After the free trial the AI needs a subscription (402: payment required).
  const plan = await getPlan(caller.userId);
  if (!planAllowsAI(plan)) return jsonError(402, PLAN_REQUIRED.error, { code: PLAN_REQUIRED.code });

  const result = await consumeQuota(kind, caller.userId, caller.ip, units);
  if (result.ok) return null;
  return NextResponse.json(
    { error: quotaMessage(result), scope: result.scope },
    { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } },
  );
}

/** Parse a JSON body, or return a 400 response. */
export async function readJson(request: Request): Promise<Record<string, unknown> | NextResponse> {
  try {
    const body = await request.json();
    if (body && typeof body === "object" && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    // fall through
  }
  return jsonError(400, "El cuerpo de la solicitud tiene que ser JSON.");
}
