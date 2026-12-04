import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const getStateExternal = vi.fn();
const getUser = vi.fn();

vi.mock("@polar-sh/sdk/2026-10", () => ({
  createPolar: () => ({ customers: { getStateExternal } }),
}));
vi.mock("@clerk/nextjs/server", () => ({
  clerkClient: async () => ({ users: { getUser } }),
  auth: async () => ({ userId: "user_1" }),
}));

import { getPlan, planAllowsAI } from "@/lib/server/billing";
import { chargeQuota } from "@/lib/server/http";
import { __clearCache } from "@/lib/server/cache";

const DAY = 24 * 3600 * 1000;
const signedUp = (daysAgo: number) =>
  getUser.mockResolvedValue({ createdAt: Date.now() - daysAgo * DAY, primaryEmailAddress: { emailAddress: "a@b.example" } });
const subscription = (over = {}) => ({
  product_id: "prod_1", amount: 800, currency: "usd", current_period_end: "2027-01-04T00:00:00Z", cancel_at_period_end: false, ...over,
});

describe("billing plan", () => {
  beforeEach(() => {
    __clearCache();
    vi.clearAllMocks();
    process.env.POLAR_ACCESS_TOKEN = "test-token";
    process.env.POLAR_PRODUCT_ID = "prod_1";
  });
  afterEach(() => {
    delete process.env.POLAR_ACCESS_TOKEN;
    delete process.env.POLAR_PRODUCT_ID;
  });

  it("is open when billing is not configured", async () => {
    delete process.env.POLAR_ACCESS_TOKEN;
    expect((await getPlan("user_1")).status).toBe("open");
    expect(getStateExternal).not.toHaveBeenCalled();
  });

  it("gives seven days of trial to someone who never paid", async () => {
    signedUp(2);
    getStateExternal.mockRejectedValue(Object.assign(new Error("Not found"), { statusCode: 404 }));
    const plan = await getPlan("user_1");
    expect(plan.status).toBe("trial");
    expect(planAllowsAI(plan)).toBe(true);
  });

  it("expires the trial after seven days and refuses the AI with 402", async () => {
    signedUp(8);
    getStateExternal.mockResolvedValue({ active_subscriptions: [] });
    expect((await getPlan("user_1")).status).toBe("expired");
    const refused = await chargeQuota("chat", { userId: "user_1", ip: "1.1.1.1" });
    expect(refused?.status).toBe(402);
    expect((await refused!.json()).code).toBe("plan_required");
  });

  it("is active with a subscription to the product, cancelled or not", async () => {
    signedUp(40);
    getStateExternal.mockResolvedValue({ active_subscriptions: [subscription({ cancel_at_period_end: true })] });
    const plan = await getPlan("user_1");
    expect(plan.status).toBe("active");
    expect(plan.cancelAtPeriodEnd).toBe(true);
    expect(plan.price).toEqual({ amount: 800, currency: "usd" });
  });

  it("ignores subscriptions to other products", async () => {
    signedUp(40);
    getStateExternal.mockResolvedValue({ active_subscriptions: [subscription({ product_id: "other" })] });
    expect((await getPlan("user_1")).status).toBe("expired");
  });

  it("lets the user through when Polar is down", async () => {
    signedUp(40);
    getStateExternal.mockRejectedValue(Object.assign(new Error("Server error"), { statusCode: 503 }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await getPlan("user_1")).status).toBe("open");
  });

  it("caches the plan, and fresh asks Polar again", async () => {
    signedUp(1);
    getStateExternal.mockResolvedValue({ active_subscriptions: [] });
    await getPlan("user_1");
    await getPlan("user_1");
    expect(getStateExternal).toHaveBeenCalledTimes(1);
    await getPlan("user_1", { fresh: true });
    expect(getStateExternal).toHaveBeenCalledTimes(2);
  });
});
