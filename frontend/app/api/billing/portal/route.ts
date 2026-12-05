import { NextResponse } from "next/server";
import { forgetPlan, isBillingConfigured, polar } from "@/lib/server/billing";
import { jsonError, requireCaller } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Open Polar's customer portal for the signed-in user: change the card,
 * download invoices, cancel. Cancelling there is one step, as the Terms
 * promise.
 */
export async function GET(request: Request) {
  const caller = await requireCaller(request);
  if (caller instanceof NextResponse) return caller;
  if (!isBillingConfigured()) return jsonError(503, "Los pagos no están habilitados en este servidor.");

  const origin = new URL(request.url).origin;
  try {
    const session = await polar().customerSessions.create({
      external_customer_id: caller.userId,
      // ?from=portal makes the billing page skip the plan cache on return.
      return_url: `${origin}/billing?from=portal`,
    });
    // Whatever changes in the portal shows on return, not five minutes later.
    forgetPlan(caller.userId);
    return NextResponse.redirect(session.customer_portal_url, 303);
  } catch (error) {
    console.error("[billing/portal]", error);
    return NextResponse.redirect(`${origin}/billing?error=portal`, 303);
  }
}
