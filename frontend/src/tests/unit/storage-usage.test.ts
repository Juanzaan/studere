import { describe, it, expect, beforeEach } from "vitest";
import { formatStorageSize, storageUsage, STORAGE_BUDGET_CHARS } from "@/lib/storage-usage";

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
  });
});
