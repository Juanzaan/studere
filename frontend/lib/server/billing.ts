/**
 * Plans and payments through Polar (polar.sh), the merchant of record: it
 * charges the card, collects each buyer country's VAT and pays out to
 * Uruguay. The app keeps no billing state of its own. A user's plan is read
 * from Polar by their Clerk user ID (Polar's "external customer ID") and
 * cached for a few minutes.
 *
 * Plans:
 *   - trial:   the first TRIAL_DAYS days after signing up, no card asked;
 *   - active:  a subscription to POLAR_PRODUCT_ID that Polar reports active
 *              (also while it runs to the end of a cancelled period);
 *   - expired: neither. Saved classes stay readable; the AI features ask
 *              for a subscription.
 *   - open:    billing is not configured (POLAR_* unset): everything works,
 *              as in the demo.
 *
 * Server only: the Polar access token never reaches the browser.
 */
import { clerkClient } from "@clerk/nextjs/server";
import { createPolar, type Polar } from "@polar-sh/sdk/2026-10";
import { cacheGet, cacheKey, cacheSet } from "@/lib/server/cache";

export const TRIAL_DAYS = 7;
const DAY_MS = 24 * 3600 * 1000;
/** How long a plan read from Polar is trusted before asking again. */
const PLAN_TTL_SECONDS = 300;
/** When Polar cannot be reached the user is let through, and asked again soon. */
const OUTAGE_TTL_SECONDS = 60;

export type PlanStatus = "trial" | "active" | "expired" | "open";

export type Plan = {
  status: PlanStatus;
  /** End of the free trial (ISO), when the user still has or had one. */
  trialEndsAt: string | null;
  /** Active plan: when the current period ends (renewal or end of access). */
  periodEndsAt: string | null;
  /** Active plan that was cancelled and will not renew. */
  cancelAtPeriodEnd: boolean;
  /** Monthly price as Polar charges it, e.g. { amount: 800, currency: "usd" } (cents). */
  price: { amount: number; currency: string } | null;
};

function env(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export function isBillingConfigured(): boolean {
  return Boolean(env("POLAR_ACCESS_TOKEN") && env("POLAR_PRODUCT_ID"));
}

export function polarProductId(): string {
  return env("POLAR_PRODUCT_ID") ?? "";
}

let client: Polar | null = null;
export function polar(): Polar {
  client ??= createPolar({
    accessToken: env("POLAR_ACCESS_TOKEN")!,
    // POLAR_ENVIRONMENT is the name Polar's own setup uses; POLAR_SERVER is kept for older configs.
    environment: (env("POLAR_ENVIRONMENT") ?? env("POLAR_SERVER")) === "sandbox" ? "sandbox" : "production",
    timeout: 10,
  });
  return client;
}

function isNotFound(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { statusCode?: unknown }).statusCode === 404;
}

/** Signup time and primary email from Clerk. */
async function clerkUser(userId: string): Promise<{ createdAt: number; email: string | null }> {
  const key = cacheKey("clerk-user", userId);
  const cached = cacheGet<{ createdAt: number; email: string | null }>(key);
  if (cached) return cached;
  const user = await (await clerkClient()).users.getUser(userId);
  const value = { createdAt: user.createdAt, email: user.primaryEmailAddress?.emailAddress ?? null };
  cacheSet(key, value, 3600);
  return value;
}

export async function userEmail(userId: string): Promise<string | null> {
  return (await clerkUser(userId)).email;
}

/**
 * The user's plan. `fresh` skips the cache, for the page a buyer lands on
 * right after paying.
 */
export async function getPlan(userId: string, { fresh = false } = {}): Promise<Plan> {
  const none: Plan = { status: "open", trialEndsAt: null, periodEndsAt: null, cancelAtPeriodEnd: false, price: null };
  if (!isBillingConfigured()) return none;

  const key = cacheKey("plan", userId);
  if (!fresh) {
    const cached = cacheGet<Plan>(key);
    if (cached) return cached;
  }

  let plan: Plan;
  try {
    const subscription = await activeSubscription(userId);
    const { createdAt } = await clerkUser(userId);
    const trialEnd = createdAt + TRIAL_DAYS * DAY_MS;
    const trialEndsAt = new Date(trialEnd).toISOString();
    if (subscription) {
      plan = {
        status: "active",
        trialEndsAt,
        periodEndsAt: subscription.current_period_end,
        cancelAtPeriodEnd: subscription.cancel_at_period_end,
        price: { amount: subscription.amount, currency: subscription.currency },
      };
    } else {
      plan = { ...none, status: Date.now() < trialEnd ? "trial" : "expired", trialEndsAt };
    }
    cacheSet(key, plan, PLAN_TTL_SECONDS);
  } catch (error) {
    // A Polar or Clerk outage must not lock paying students out.
    console.error("[billing] could not read the plan", error);
    plan = { ...none, status: "open" };
    cacheSet(key, plan, OUTAGE_TTL_SECONDS);
  }
  return plan;
}

async function activeSubscription(userId: string) {
  try {
    const state = await polar().customers.getStateExternal(userId);
    if (!("active_subscriptions" in state)) return null;
    const product = polarProductId();
    return state.active_subscriptions.find((s) => s.product_id === product) ?? null;
  } catch (error) {
    if (isNotFound(error)) return null; // never bought anything
    throw error;
  }
}

export type Offer = { amount: number; currency: string; interval: string | null; name: string };

/**
 * The plan on sale, as set up in Polar (price in cents), so the price is
 * shown before checkout. Null when billing is off or Polar cannot answer.
 */
export async function getOffer(): Promise<Offer | null> {
  if (!isBillingConfigured()) return null;
  const key = cacheKey("offer", polarProductId());
  const cached = cacheGet<Offer>(key);
  if (cached) return cached;
  try {
    const product = await polar().products.get(polarProductId());
    const price = product.prices.find(
      (p): p is typeof p & { price_amount: number; price_currency: string } =>
        !p.is_archived && "price_amount" in p && typeof p.price_amount === "number",
    );
    if (!price) return null;
    const offer = { amount: price.price_amount, currency: price.price_currency, interval: product.recurring_interval, name: product.name };
    cacheSet(key, offer, 3600);
    return offer;
  } catch (error) {
    console.error("[billing] could not read the product", error);
    return null;
  }
}

/** Forget the cached plan, e.g. after a checkout or a cancellation. */
export function forgetPlan(userId: string) {
  cacheSet(cacheKey("plan", userId), null, 1);
}

/** The message and code an AI route answers with when the plan does not allow it. */
export const PLAN_REQUIRED = {
  code: "plan_required",
  error: `Tu prueba de ${TRIAL_DAYS} días terminó. Suscribite para seguir usando la IA; tus clases guardadas siguen acá.`,
} as const;

export function planAllowsAI(plan: Plan): boolean {
  return plan.status !== "expired";
}
