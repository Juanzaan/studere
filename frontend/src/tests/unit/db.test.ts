import { afterEach, describe, expect, it, vi } from "vitest";
import { openUserDb, requestPersistence, type StoreName } from "@/lib/db";

const STORES: StoreName[] = ["sessions", "materias", "attempts", "meta"];

describe("openUserDb", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(STORES)("round-trips put/getAll/delete in %s", async (store) => {
    const db = await openUserDb(`roundtrip-${store}`);
    expect(db).not.toBeNull();
    await db!.put(store, { id: "a", n: 1 });
    await db!.put(store, { id: "b", n: 2 });
    await db!.put(store, { id: "a", n: 3 });
    const all = await db!.getAll<{ id: string; n: number }>(store);
    expect(all.sort((x, y) => x.id.localeCompare(y.id))).toEqual([
      { id: "a", n: 3 },
      { id: "b", n: 2 },
    ]);
    await db!.delete(store, "a");
    expect(await db!.getAll(store)).toEqual([{ id: "b", n: 2 }]);
    await db!.clear(store);
    expect(await db!.getAll(store)).toEqual([]);
  });

  it("putMany stores 300 records in one call", async () => {
    const db = await openUserDb("bulk");
    const rows = Array.from({ length: 300 }, (_, i) => ({ id: `r${i}` }));
    await db!.putMany("sessions", rows);
    expect(await db!.getAll("sessions")).toHaveLength(300);
  });

  it("isolates data between users", async () => {
    const a = await openUserDb("user-a");
    const b = await openUserDb("user-b");
    await a!.put("meta", { id: "x" });
    expect(await b!.getAll("meta")).toEqual([]);
    expect(await a!.getAll("meta")).toEqual([{ id: "x" }]);
  });

  it("returns null when opening hangs (e.g. blocked by another tab) for 5 s", async () => {
    vi.useFakeTimers();
    try {
      const hanging = { onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null };
      vi.stubGlobal("indexedDB", { open: vi.fn(() => hanging) });
      const result = openUserDb("hangs");
      await vi.advanceTimersByTimeAsync(5000);
      await expect(result).resolves.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns null when indexedDB is unavailable", async () => {
    vi.stubGlobal("indexedDB", undefined);
    expect(await openUserDb("none")).toBeNull();
  });
});

describe("requestPersistence", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the result of navigator.storage.persist()", async () => {
    vi.stubGlobal("navigator", { storage: { persist: vi.fn().mockResolvedValue(true) } });
    expect(await requestPersistence()).toBe(true);
  });

  it("returns false when unsupported or failing", async () => {
    vi.stubGlobal("navigator", {});
    expect(await requestPersistence()).toBe(false);
    vi.stubGlobal("navigator", { storage: { persist: vi.fn().mockRejectedValue(new Error("x")) } });
    expect(await requestPersistence()).toBe(false);
  });
});
