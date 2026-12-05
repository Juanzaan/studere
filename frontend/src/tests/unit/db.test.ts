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

  it("an open that succeeds after the timeout is closed and reported through onLateOpen", async () => {
    vi.useFakeTimers();
    try {
      const close = vi.fn();
      const late: Record<string, unknown> = { onsuccess: null, onerror: null, onupgradeneeded: null, result: { close } };
      vi.stubGlobal("indexedDB", { open: vi.fn(() => late) });
      const onLateOpen = vi.fn();
      const result = openUserDb("late", { onLateOpen });
      await vi.advanceTimersByTimeAsync(5000);
      await expect(result).resolves.toBeNull();
      expect(onLateOpen).not.toHaveBeenCalled();
      (late.onsuccess as () => void)();
      await vi.advanceTimersByTimeAsync(0);
      expect(close).toHaveBeenCalled();
      expect(onLateOpen).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns null when indexedDB is unavailable", async () => {
    vi.stubGlobal("indexedDB", undefined);
    expect(await openUserDb("none")).toBeNull();
  });
});

describe("openUserDb connection recovery", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("returns null when the open request fails", async () => {
    const failing: Record<string, unknown> = { onsuccess: null, onerror: null, onupgradeneeded: null, error: new DOMException("no", "UnknownError") };
    vi.stubGlobal("indexedDB", {
      open: vi.fn(() => {
        queueMicrotask(() => (failing.onerror as () => void)?.());
        return failing;
      }),
    });
    expect(await openUserDb("open-error")).toBeNull();
  });

  it("reopens and retries once when the connection was lost (InvalidStateError)", async () => {
    const db = await openUserDb("lost-once");
    const transaction = vi.spyOn(IDBDatabase.prototype, "transaction").mockImplementationOnce(() => {
      throw new DOMException("Connection to Indexed Database server lost", "InvalidStateError");
    });
    await expect(db!.put("sessions", { id: "kept" })).resolves.toBeUndefined();
    expect(transaction).toHaveBeenCalledTimes(2);
    expect(await db!.getAll("sessions")).toEqual([{ id: "kept" }]);
  });

  it("retries an UnknownError once, then gives up with the error", async () => {
    const db = await openUserDb("lost-twice");
    vi.spyOn(IDBDatabase.prototype, "transaction").mockImplementation(() => {
      throw new DOMException("gone", "UnknownError");
    });
    await expect(db!.putMany("sessions", [{ id: "x" }])).rejects.toMatchObject({ name: "UnknownError" });
    expect(IDBDatabase.prototype.transaction).toHaveBeenCalledTimes(2);
  });

  it("does not retry other errors", async () => {
    const db = await openUserDb("data-error");
    vi.spyOn(IDBDatabase.prototype, "transaction").mockImplementation(() => {
      throw new DOMException("bad", "DataError");
    });
    await expect(db!.put("sessions", { id: "x" })).rejects.toMatchObject({ name: "DataError" });
    expect(IDBDatabase.prototype.transaction).toHaveBeenCalledTimes(1);
  });

  it("reopens after another tab upgraded the database (versionchange)", async () => {
    const db = await openUserDb("upgraded");
    await db!.put("sessions", { id: "before" });
    const other = indexedDB.open("studere-upgraded", 2);
    const upgraded = await new Promise<IDBDatabase>((resolve, reject) => {
      other.onsuccess = () => resolve(other.result);
      other.onerror = () => reject(other.error);
    });
    upgraded.close();
    await db!.put("sessions", { id: "after" });
    const rows = await db!.getAll<{ id: string }>("sessions");
    expect(rows.map((r) => r.id).sort()).toEqual(["after", "before"]);
  });
});

describe("requestPersistence", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("does not ask when the storage is already persistent", async () => {
    const persist = vi.fn().mockResolvedValue(true);
    vi.stubGlobal("navigator", { storage: { persist, persisted: vi.fn().mockResolvedValue(true) } });
    expect(await requestPersistence("user-p1")).toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });

  it("asks at most once per account (Firefox shows a prompt each time)", async () => {
    const persist = vi.fn().mockResolvedValue(false);
    vi.stubGlobal("navigator", { storage: { persist, persisted: vi.fn().mockResolvedValue(false) } });
    expect(await requestPersistence("user-p2")).toBe(false);
    expect(await requestPersistence("user-p2")).toBe(false);
    expect(persist).toHaveBeenCalledTimes(1);
    // Another account on this browser is asked once too.
    await requestPersistence("user-p3");
    expect(persist).toHaveBeenCalledTimes(2);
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
