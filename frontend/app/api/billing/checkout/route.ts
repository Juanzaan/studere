import { NextResponse } from "next/server";
import { getPlan, isBillingConfigured, polar, polarProductId, userEmail } from "@/lib/server/billing";
import { jsonError, requireCaller } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Start a Polar checkout for the signed-in user and send the browser there.
 * The Clerk user ID goes as the external customer ID, which is how the plan
 * is found again (lib/server/billing.ts).
 */
export async function GET(request: Request) {
  const caller = await requireCaller(request);
  if (caller instanceof NextResponse) return caller;
  if (!isBillingConfigured()) return jsonError(503, "Los pagos no están habilitados en este servidor.");

  const origin = new URL(request.url).origin;
  const plan = await getPlan(caller.userId, { fresh: true });
  if (plan.status === "active") return NextResponse.redirect(`${origin}/billing`, 303);

  try {
    const checkout = await polar().checkouts.create({
      products: [polarProductId()],
      external_customer_id: caller.userId,
      customer_email: (await userEmail(caller.userId)) ?? undefined,
      success_url: `${origin}/billing?paid=1`,
      return_url: `${origin}/billing`,
      locale: "es",
    });
    return NextResponse.redirect(checkout.url, 303);
  } catch (error) {
    console.error("[billing/checkout]", error);
    return NextResponse.redirect(`${origin}/billing?error=checkout`, 303);
  }
}
