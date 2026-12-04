import { NextResponse } from "next/server";
import { getOffer, getPlan, isBillingConfigured, TRIAL_DAYS } from "@/lib/server/billing";
import { requireCaller } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The signed-in user's plan. `?fresh=1` asks Polar instead of the cache (after paying). */
export async function GET(request: Request) {
  const caller = await requireCaller(request);
  if (caller instanceof NextResponse) return caller;
  const fresh = new URL(request.url).searchParams.get("fresh") === "1";
  const [plan, offer] = await Promise.all([getPlan(caller.userId, { fresh }), getOffer()]);
  return NextResponse.json({ plan, offer, trialDays: TRIAL_DAYS, billing: isBillingConfigured() });
}
