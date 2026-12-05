import { afterEach, describe, it, expect, beforeEach, vi } from "vitest";
import { formatStorageSize, measureStorageUsage, storageUsage, STORAGE_BUDGET_CHARS } from "@/lib/storage-usage";
import { hydrateStorage } from "@/lib/storage-hydrate";
import { flushStorageWrites, resetStorageForTests } from "@/lib/storage-cache";

describe("storageUsage", () => {
  beforeEach(() => localStorage.clear());

  it("counts the keys and values this site stores", () => {
    localStorage.setItem("abc", "x".repeat(997));
    const usage = storageUsage();
    expect(usage.usedChars).toBe(1000);
    expect(usage.ratio).toBeCloseTo(1000 / STORAGE_BUDGET_CHARS);
  });

  it("formats sizes in Spanish", () => {
    expect(formatStorageSize(1_234_567)).toBe("1,2 MB");
    expect(formatStorageSize(45_000)).toBe("45 KB");
    expect(formatStorageSize(12_500_000_000)).toBe("12,5 GB");
  });
});

describe("measureStorageUsage", () => {
  beforeEach(() => resetStorageForTests());
  afterEach(async () => {
    await flushStorageWrites();
    resetStorageForTests();
    vi.unstubAllGlobals();
  });

  it("measures localStorage before IndexedDB is in use", async () => {
    localStorage.setItem("abc", "x".repeat(997));
    await expect(measureStorageUsage()).resolves.toMatchObject({ usedChars: 1000, budgetChars: STORAGE_BUDGET_CHARS });
  });

  it("reports the browser's estimate once classes live in IndexedDB", async () => {
    await hydrateStorage(`usage-${Date.now()}`);
    vi.stubGlobal("navigator", { ...navigator, storage: { estimate: async () => ({ usage: 2_000_000, quota: 8_000_000 }) } });
    await expect(measureStorageUsage()).resolves.toEqual({ usedChars: 2_000_000, budgetChars: 8_000_000, ratio: 0.25 });
  });
});
