import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UserDb } from "@/lib/db";

vi.mock("@/lib/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db")>();
  return {
    ...actual,
    openUserDb: vi.fn(actual.openUserDb),
    requestPersistence: vi.fn(async () => true),
  };
});

import * as dbModule from "@/lib/db";
import { hydrateStorage } from "@/lib/storage-hydrate";
import { flushStorageWrites, hydratedUserId, isStorageReady, resetStorage, resetStorageForTests, storageMode } from "@/lib/storage-cache";
import {
  deleteSession,
  getCachedMaterias,
  getSessionById,
  getSessions,
  patchSession,
  putMateriasVerbatim,
  putSessionsVerbatim,
  removeMateria,
  saveSessions,
  restoreSession,
  upsertSession,
  writeMaterias,
} from "@/lib/storage";
import {
  getFlashcardAttempts,
  getItemAttempts,
  getQuizAttempts,
  mergeAttemptRecords,
  saveItemAttempt,
  saveQuizAttempt,
} from "@/lib/analytics-storage";
import type { StudySession } from "@/lib/types";

const SESSIONS_KEY = "studere.sessions.v1";
const QUIZ_KEY = "studere.quiz-attempts.v1";
const FLASHCARD_KEY = "studere.flashcard-attempts.v1";
const ITEM_KEY = "studere.item-attempts.v1";

const actualDb = await vi.importActual<typeof import("@/lib/db")>("@/lib/db");

let userSeq = 0;
function newUser() {
  userSeq += 1;
  return `hydrate-${Date.now()}-${userSeq}`;
}

function session(id: string, title = `Clase ${id}`): StudySession {
  return {
    id,
    title,
    course: "Historia",
    createdAt: "2026-11-01T10:00:00.000Z",
    starred: false,
    sourceFileName: "clase.m4a",
    sourceFileType: "audio/mp4",
    sourceKind: "audio",
    templateId: "class-summary",
    transcript: [],
    summary: "Resumen",
    keyConcepts: [],
    flashcards: [],
    quiz: [],
    actionItems: [],
    mindMap: { id: "root", label: title, children: [] },
    bookmarks: [],
    comments: [],
    insights: [],
    chatHistory: [],
    stats: { wordCount: 1, segmentCount: 0, estimatedDurationMinutes: 1 },
    studyMetrics: { completionRate: 0, quizAccuracy: 0, reviewCount: 0 },
  };
}

function seedLegacy() {
  localStorage.setItem(SESSIONS_KEY, JSON.stringify([session("a"), session("b")]));
  localStorage.setItem(QUIZ_KEY, JSON.stringify([{ sessionId: "a", timestamp: "2026-11-01T10:00:00.000Z", correct: 3, total: 5 }]));
  localStorage.setItem(FLASHCARD_KEY, JSON.stringify([{ sessionId: "b", timestamp: "2026-11-02T10:00:00.000Z", reviewed: 7 }]));
  localStorage.setItem(ITEM_KEY, JSON.stringify([
    { sessionId: "a", itemId: "q_1", kind: "quiz", correct: true, at: "2026-11-01T10:00:00.000Z" },
    { sessionId: "a", itemId: "q_1", kind: "quiz", correct: true, at: "2026-11-01T10:00:00.000Z" },
  ]));
}

describe("hydrateStorage", () => {
  beforeEach(() => {
    resetStorageForTests();
    vi.mocked(dbModule.openUserDb).mockImplementation(actualDb.openUserDb);
    vi.mocked(dbModule.requestPersistence).mockClear();
  });
  afterEach(async () => {
    await flushStorageWrites();
    resetStorageForTests();
  });

  it("migrates legacy sessions and attempts, then the legacy keys are gone", async () => {
    seedLegacy();
    const user = newUser();
    await expect(hydrateStorage(user)).resolves.toBe("indexeddb");
    expect(isStorageReady()).toBe(true);
    expect(getSessions().map((s) => s.id).sort()).toEqual(["a", "b"]);
    expect(getQuizAttempts()).toHaveLength(1);
    expect(getFlashcardAttempts()).toHaveLength(1);
    // Two identical item attempts stay two.
    expect(getItemAttempts("a")).toHaveLength(2);
    for (const key of [SESSIONS_KEY, QUIZ_KEY, FLASHCARD_KEY, ITEM_KEY]) {
      expect(localStorage.getItem(key)).toBeNull();
    }
    // The data really is in the user's database, with the migration marked.
    const db = (await actualDb.openUserDb(user)) as UserDb;
    expect(await db.getAll("sessions")).toHaveLength(2);
    expect(await db.getAll("attempts")).toHaveLength(4);
    const meta = await db.getAll<{ id: string; at: string }>("meta");
    expect(meta.find((m) => m.id === "migrated")?.at).toEqual(expect.any(String));
    expect(dbModule.requestPersistence).toHaveBeenCalledTimes(1);
    expect(dbModule.requestPersistence).toHaveBeenCalledWith(user);
  });

  it("keeps the old key when a write fails", async () => {
    seedLegacy();
    vi.mocked(dbModule.openUserDb).mockImplementationOnce(async (id) => {
      const db = await actualDb.openUserDb(id);
      return { ...db!, putMany: () => Promise.reject(new Error("disk")) };
    });
    await hydrateStorage(newUser());
    expect(localStorage.getItem(SESSIONS_KEY)).not.toBeNull();
    expect(localStorage.getItem(QUIZ_KEY)).not.toBeNull();
    expect(localStorage.getItem(ITEM_KEY)).not.toBeNull();
    // The classes are still on screen for this visit.
    expect(getSessions()).toHaveLength(2);
  });

  it("migrates the parsable sessions out of a corrupt list", async () => {
    localStorage.setItem(SESSIONS_KEY, "{not json");
    await expect(hydrateStorage(newUser())).resolves.toBe("indexeddb");
    expect(getSessions()).toEqual([]);
    expect(localStorage.getItem(SESSIONS_KEY)).toBe("{not json");
    // Usable: a new class saves and reads back.
    expect(upsertSession(session("new"))).toBe(true);
    expect(getSessionById("new")?.title).toBe("Clase new");
  });

  it("keeps a list entry it cannot migrate, and migrates the rest", async () => {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([session("ok"), 42]));
    await hydrateStorage(newUser());
    expect(getSessions().map((s) => s.id)).toEqual(["ok"]);
    expect(localStorage.getItem(SESSIONS_KEY)).not.toBeNull();
  });

  it("a second user starts empty after the first migrated", async () => {
    seedLegacy();
    await hydrateStorage(newUser());
    expect(getSessions()).toHaveLength(2);
    await flushStorageWrites();
    await hydrateStorage(newUser());
    expect(getSessions()).toEqual([]);
    expect(getQuizAttempts()).toEqual([]);
  });

  it("falls back to localStorage when IndexedDB cannot open", async () => {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([session("ls")]));
    vi.mocked(dbModule.openUserDb).mockResolvedValueOnce(null);
    await expect(hydrateStorage(newUser())).resolves.toBe("localstorage");
    expect(getSessions().map((s) => s.id)).toEqual(["ls"]);
    upsertSession(session("ls2"));
    expect(JSON.parse(localStorage.getItem(SESSIONS_KEY)!)).toHaveLength(2);
    expect(dbModule.requestPersistence).not.toHaveBeenCalled();
  });

  it("persists writes through to the database", async () => {
    const user = newUser();
    await hydrateStorage(user);
    upsertSession(session("w1"));
    patchSession("w1", { starred: true });
    upsertSession(session("w2"));
    deleteSession("w2");
    saveQuizAttempt({ sessionId: "w1", timestamp: "2026-11-03T10:00:00.000Z", correct: 1, total: 2 });
    saveItemAttempt({ sessionId: "w1", itemId: "q_9", kind: "quiz", correct: false, at: "2026-11-03T10:00:00.000Z" });
    await flushStorageWrites();
    expect(localStorage.getItem(SESSIONS_KEY)).toBeNull();

    resetStorageForTests();
    await hydrateStorage(user);
    const sessions = getSessions();
    expect(sessions.map((s) => s.id)).toEqual(["w1"]);
    expect(sessions[0].starred).toBe(true);
    expect(getQuizAttempts()).toHaveLength(1);
    expect(getItemAttempts("w1")).toHaveLength(1);
  });

  it("stamps updatedAt on writes and keeps a tombstone for deletes", async () => {
    const user = newUser();
    await hydrateStorage(user);
    upsertSession(session("t"));
    const removed = deleteSession("t");
    expect(removed?.id).toBe("t");
    await flushStorageWrites();
    const db = (await actualDb.openUserDb(user)) as UserDb;
    const rows = await db.getAll<{ id: string; deletedAt?: string; updatedAt?: string }>("sessions");
    expect(rows).toEqual([{ id: "t", deletedAt: expect.any(String), updatedAt: expect.any(String) }]);
    // Undo brings it back.
    expect(restoreSession(removed!)).toBe(true);
    expect(getSessionById("t")).not.toBeNull();
  });

  it("legacy copy edited after migration wins while the database copy is unedited", async () => {
    const user = newUser();
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([session("x", "Original")]));
    await hydrateStorage(user);
    await flushStorageWrites();
    expect(localStorage.getItem(SESSIONS_KEY)).toBeNull();
    // An old-version tab keeps editing and writes the legacy key again.
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([session("x", "Editada en la pestaña vieja")]));
    resetStorageForTests();
    await hydrateStorage(user);
    expect(getSessionById("x")?.title).toBe("Editada en la pestaña vieja");
    expect(localStorage.getItem(SESSIONS_KEY)).toBeNull();
    // And it is persisted, not only on screen.
    await flushStorageWrites();
    resetStorageForTests();
    await hydrateStorage(user);
    expect(getSessionById("x")?.title).toBe("Editada en la pestaña vieja");
  });

  it("keeps the legacy key when both copies were edited after migration (conflict)", async () => {
    const user = newUser();
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([session("x", "Original")]));
    await hydrateStorage(user);
    patchSession("x", { title: "Editada en la app nueva" });
    await flushStorageWrites();
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([session("x", "Editada en la pestaña vieja")]));
    resetStorageForTests();
    await hydrateStorage(user);
    expect(getSessionById("x")?.title).toBe("Editada en la app nueva");
    expect(JSON.parse(localStorage.getItem(SESSIONS_KEY)!)[0].title).toBe("Editada en la pestaña vieja");
  });

  it("drops a legacy copy identical to the database copy", async () => {
    const user = newUser();
    await hydrateStorage(user);
    upsertSession(session("x", "Igual"));
    await flushStorageWrites();
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([session("x", "Igual")]));
    resetStorageForTests();
    await hydrateStorage(user);
    expect(localStorage.getItem(SESSIONS_KEY)).toBeNull();
    expect(getSessions()).toHaveLength(1);
  });

  it("later legacy data only goes to the account that received the first migration", async () => {
    const a = newUser();
    const b = newUser();
    seedLegacy();
    await hydrateStorage(a);
    await flushStorageWrites();
    // An old-version tab of A writes the unscoped keys again.
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([session("late")]));
    localStorage.setItem(QUIZ_KEY, JSON.stringify([{ sessionId: "late", timestamp: "2026-11-05T10:00:00.000Z", correct: 1, total: 1 }]));
    resetStorageForTests();
    await hydrateStorage(b);
    expect(getSessions()).toEqual([]);
    expect(getQuizAttempts()).toEqual([]);
    expect(localStorage.getItem(SESSIONS_KEY)).not.toBeNull();
    expect(localStorage.getItem(QUIZ_KEY)).not.toBeNull();
    // A gets it on the next visit.
    await flushStorageWrites();
    resetStorageForTests();
    await hydrateStorage(a);
    expect(getSessionById("late")).not.toBeNull();
    expect(localStorage.getItem(SESSIONS_KEY)).toBeNull();
  });

  it("an account in localStorage fallback owns the legacy keys it writes", async () => {
    const a = newUser();
    vi.mocked(dbModule.openUserDb).mockResolvedValueOnce(null);
    await hydrateStorage(a);
    upsertSession(session("fallback"));
    resetStorageForTests();
    await hydrateStorage(newUser());
    expect(getSessions()).toEqual([]);
    expect(localStorage.getItem(SESSIONS_KEY)).not.toBeNull();
  });

  it("holds materias in both modes", async () => {
    const user = newUser();
    await hydrateStorage(user);
    writeMaterias([{ id: "m1", name: "Historia" }, { id: "m2", name: "Física" }]);
    removeMateria("m2");
    await flushStorageWrites();
    resetStorageForTests();
    await hydrateStorage(user);
    expect(getCachedMaterias<{ id: string; name: string }>().map((m) => m.name)).toEqual(["Historia"]);

    resetStorageForTests();
    vi.mocked(dbModule.openUserDb).mockResolvedValueOnce(null);
    await hydrateStorage(newUser());
    writeMaterias([{ id: "m3", name: "Química" }]);
    expect(JSON.parse(localStorage.getItem("studere.materias.v1")!)).toEqual([
      expect.objectContaining({ id: "m3", name: "Química" }),
    ]);
    expect(getCachedMaterias()).toHaveLength(1);
  });

  it("moves fallback-mode materias into the database once IndexedDB works, only for their owner", async () => {
    const a = newUser();
    vi.mocked(dbModule.openUserDb).mockResolvedValueOnce(null);
    await hydrateStorage(a);
    writeMaterias([{ id: "m-fb", name: "Física" }]);
    expect(localStorage.getItem("studere.materias.v1")).not.toBeNull();

    // Another account on this browser does not receive them.
    resetStorageForTests();
    await hydrateStorage(newUser());
    expect(getCachedMaterias()).toEqual([]);
    expect(localStorage.getItem("studere.materias.v1")).not.toBeNull();

    // Their owner does, and the key goes once they are written.
    await flushStorageWrites();
    resetStorageForTests();
    await hydrateStorage(a);
    expect(getCachedMaterias<{ id: string; name: string }>().map((m) => m.name)).toEqual(["Física"]);
    expect(localStorage.getItem("studere.materias.v1")).toBeNull();
    await flushStorageWrites();
    resetStorageForTests();
    await hydrateStorage(a);
    expect(getCachedMaterias()).toHaveLength(1);
  });

  it("starting another account's hydration tells subscribers to drop the old cache at once", async () => {
    await hydrateStorage(newUser());
    upsertSession(session("from-a"));
    const events = ["studere:sessions-updated", "studere:materias-updated", "studere:analytics-updated"];
    const seen: string[] = [];
    const listeners = events.map((name) => {
      const listener = () => {
        // Subscribers re-read right away: they must not get the old account's data.
        if (name === "studere:sessions-updated") expect(getSessions()).toEqual([]);
        seen.push(name);
      };
      window.addEventListener(name, listener);
      return () => window.removeEventListener(name, listener);
    });
    const next = hydrateStorage(newUser());
    expect(seen.sort()).toEqual([...events].sort());
    listeners.forEach((off) => off());
    await next;
  });

  it("an account switch during the migration does not put the first account's classes in the second's cache", async () => {
    seedLegacy();
    const a = newUser();
    const b = newUser();
    let releaseMeta!: () => void;
    const metaGate = new Promise<void>((resolve) => (releaseMeta = resolve));
    vi.mocked(dbModule.openUserDb).mockImplementationOnce(async (id) => {
      const db = (await actualDb.openUserDb(id))!;
      return {
        ...db,
        getAll: async <T,>(store: Parameters<UserDb["getAll"]>[0]) => {
          if (store === "meta") await metaGate;
          return db.getAll<T>(store);
        },
      };
    });
    const first = hydrateStorage(a);
    await vi.waitFor(() => expect(localStorage.getItem("studere.legacy-owner")).toBe(a));
    await hydrateStorage(b);
    expect(getSessions()).toEqual([]);
    releaseMeta();
    await first;
    expect(getSessions()).toEqual([]);
    expect(getQuizAttempts()).toEqual([]);
  });

  it("a write that still fails after the retry waits in a pending queue and lands on the next load", async () => {
    const user = newUser();
    vi.mocked(dbModule.openUserDb).mockImplementationOnce(async (id) => {
      const db = await actualDb.openUserDb(id);
      return { ...db!, putMany: () => Promise.reject(new DOMException("lost", "UnknownError")) };
    });
    const failed = vi.fn();
    window.addEventListener("studere:storage-write-failed", failed);
    await hydrateStorage(user);
    upsertSession(session("kept", "No la pierdas"));
    await flushStorageWrites();
    window.removeEventListener("studere:storage-write-failed", failed);
    expect(failed).toHaveBeenCalledTimes(1);
    expect((failed.mock.calls[0][0] as CustomEvent).detail).toEqual({ queued: true });
    expect(localStorage.getItem(`studere.pending-writes.${user}`)).not.toBeNull();

    // Reload: the queue is replayed into the database, then cleared.
    resetStorageForTests();
    await hydrateStorage(user);
    expect(getSessionById("kept")?.title).toBe("No la pierdas");
    expect(localStorage.getItem(`studere.pending-writes.${user}`)).toBeNull();
    const db = (await actualDb.openUserDb(user)) as UserDb;
    expect((await db.getAll<{ id: string }>("sessions")).map((r) => r.id)).toEqual(["kept"]);
  });

  it("a pending write older than the database copy does not replace it", async () => {
    const user = newUser();
    await hydrateStorage(user);
    upsertSession(session("x", "Nueva"));
    await flushStorageWrites();
    localStorage.setItem(
      `studere.pending-writes.${user}`,
      JSON.stringify({ sessions: [{ ...session("x", "Vieja"), updatedAt: "2000-01-01T00:00:00.000Z" }] }),
    );
    resetStorageForTests();
    await hydrateStorage(user);
    expect(getSessionById("x")?.title).toBe("Nueva");
    expect(localStorage.getItem(`studere.pending-writes.${user}`)).toBeNull();
  });

  it("adopts writes another tab made for the same account", async () => {
    const user = newUser();
    await hydrateStorage(user);
    upsertSession(session("shared", "Vieja"));
    const otherTab = new BroadcastChannel(`studere-storage-${user}`);
    const seen = vi.fn();
    window.addEventListener("studere:sessions-updated", seen);
    otherTab.postMessage({
      userId: user,
      collection: "sessions",
      records: [{ ...session("shared", "Desde otra pestaña"), updatedAt: new Date(Date.now() + 1000).toISOString() }],
    });
    await vi.waitFor(() => expect(getSessionById("shared")?.title).toBe("Desde otra pestaña"));
    expect(seen).toHaveBeenCalled();
    window.removeEventListener("studere:sessions-updated", seen);
    otherTab.close();
  });

  it("after a sign-out, reads stay empty and writes are refused until the next account loads", async () => {
    // Unscoped keys left on this browser (they may be another account's).
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([session("legacy")]));
    localStorage.setItem(QUIZ_KEY, JSON.stringify([{ sessionId: "legacy", timestamp: "2026-11-01T10:00:00.000Z", correct: 1, total: 1 }]));
    localStorage.setItem("studere.materias.v1", JSON.stringify([{ id: "m-legacy", name: "Ajena" }]));
    localStorage.setItem("studere.legacy-owner", "someone-else");
    const user = newUser();
    await hydrateStorage(user);
    upsertSession(session("mine"));
    await flushStorageWrites();
    resetStorage();

    expect(getSessions()).toEqual([]);
    expect(getCachedMaterias()).toEqual([]);
    expect(getQuizAttempts()).toEqual([]);
    expect(getItemAttempts()).toEqual([]);

    const before = {
      sessions: localStorage.getItem(SESSIONS_KEY),
      quiz: localStorage.getItem(QUIZ_KEY),
      item: localStorage.getItem(ITEM_KEY),
      materias: localStorage.getItem("studere.materias.v1"),
    };
    expect(upsertSession(session("orphan"))).toBe(false);
    expect(saveSessions([session("orphan")])).toBe(false);
    expect(writeMaterias([{ id: "m-orphan" }])).toBe(false);
    putSessionsVerbatim([{ ...session("orphan"), updatedAt: "2026-11-01T10:00:00.000Z" }]);
    putMateriasVerbatim([{ id: "m-orphan", updatedAt: "2026-11-01T10:00:00.000Z" }]);
    expect(mergeAttemptRecords([{ id: "item:x:0", type: "item", seq: 1, attempt: { sessionId: "s", itemId: "q", kind: "quiz", correct: true, at: "2026-11-01T10:00:00.000Z" } }])).toBe(0);
    saveQuizAttempt({ sessionId: "orphan", timestamp: "2026-11-01T10:00:00.000Z", correct: 1, total: 1 });
    saveItemAttempt({ sessionId: "orphan", itemId: "q", kind: "quiz", correct: true, at: "2026-11-01T10:00:00.000Z" });
    expect({
      sessions: localStorage.getItem(SESSIONS_KEY),
      quiz: localStorage.getItem(QUIZ_KEY),
      item: localStorage.getItem(ITEM_KEY),
      materias: localStorage.getItem("studere.materias.v1"),
    }).toEqual(before);

    // The same account signs back in: its classes are there again.
    await hydrateStorage(user);
    expect(getSessions().map((s) => s.id)).toEqual(["mine"]);
  });

  it("when IndexedDB opens after the timeout, loads the account from it, keeping the fallback writes", async () => {
    const user = newUser();
    // An earlier visit stored a class in the account's database.
    const earlier = (await actualDb.openUserDb(user)) as UserDb;
    await earlier.put("sessions", { ...session("in-db", "Guardada"), updatedAt: "2026-11-01T10:00:00.000Z" });

    let lateOpen: (() => void) | undefined;
    vi.mocked(dbModule.openUserDb).mockImplementationOnce(async (_id, options) => {
      lateOpen = options?.onLateOpen;
      return null;
    });
    await expect(hydrateStorage(user)).resolves.toBe("localstorage");
    // Written while on the fallback.
    upsertSession(session("in-fallback", "Durante la espera"));
    expect(lateOpen).toBeTypeOf("function");

    const seen = vi.fn();
    window.addEventListener("studere:sessions-updated", seen);
    lateOpen!();
    await vi.waitFor(() => expect(storageMode()).toBe("indexeddb"));
    await vi.waitFor(() => expect(isStorageReady()).toBe(true));
    window.removeEventListener("studere:sessions-updated", seen);
    expect(seen).toHaveBeenCalled();
    expect(getSessions().map((s) => s.id).sort()).toEqual(["in-db", "in-fallback"]);
    await vi.waitFor(() => expect(localStorage.getItem(SESSIONS_KEY)).toBeNull());
  });

  it("keeps serving and saving on the fallback while the late load runs, and keeps those saves", async () => {
    const user = newUser();
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([{ ...session("existing", "Antes"), updatedAt: "2026-11-01T10:00:00.000Z" }]));
    let lateOpen: (() => void) | undefined;
    vi.mocked(dbModule.openUserDb).mockImplementationOnce(async (_id, options) => {
      lateOpen = options?.onLateOpen;
      return null;
    });
    await hydrateStorage(user);
    expect(getSessionById("existing")).not.toBeNull();

    // The late load reads the database slowly.
    let releaseRead!: () => void;
    const readGate = new Promise<void>((resolve) => (releaseRead = resolve));
    vi.mocked(dbModule.openUserDb).mockImplementationOnce(async (id) => {
      const db = (await actualDb.openUserDb(id))!;
      return {
        ...db,
        getAll: async <T,>(store: Parameters<UserDb["getAll"]>[0]) => {
          await readGate;
          return db.getAll<T>(store);
        },
      };
    });
    const missing: string[] = [];
    const check = () => {
      if (!getSessionById("existing")) missing.push(storageMode());
    };
    window.addEventListener("studere:sessions-updated", check);
    window.addEventListener("studere:materias-updated", check);
    lateOpen!();
    await new Promise((resolve) => setTimeout(resolve, 10));

    // Mid-load: the class is there and every save works.
    check();
    expect(upsertSession(session("during", "Durante"))).toBe(true);
    expect(patchSession("existing", { title: "Editada durante" })).not.toBeNull();
    saveQuizAttempt({ sessionId: "existing", timestamp: "2026-12-05T10:00:00.000Z", correct: 2, total: 3 });
    expect(getQuizAttempts()).toHaveLength(1);

    releaseRead();
    await vi.waitFor(() => expect(storageMode()).toBe("indexeddb"));
    window.removeEventListener("studere:sessions-updated", check);
    window.removeEventListener("studere:materias-updated", check);
    expect(missing).toEqual([]);
    expect(getSessionById("existing")?.title).toBe("Editada durante");
    expect(getSessionById("during")).not.toBeNull();
    expect(getQuizAttempts()).toHaveLength(1);

    // All of it lands in the database.
    await vi.waitFor(() => expect(localStorage.getItem(SESSIONS_KEY)).toBeNull());
    await vi.waitFor(() => expect(localStorage.getItem(QUIZ_KEY)).toBeNull());
    const db = (await actualDb.openUserDb(user)) as UserDb;
    const stored = await db.getAll<StudySession>("sessions");
    expect(stored.map((r) => r.id).sort()).toEqual(["during", "existing"]);
    expect(stored.find((r) => r.id === "existing")?.title).toBe("Editada durante");
    expect((await db.getAll<{ type: string }>("attempts")).filter((r) => r.type === "quiz")).toHaveLength(1);
  });

  it("a legacy key changed after it was read for the migration is kept", async () => {
    const user = newUser();
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([session("old-tab")]));
    let releaseWrite!: () => void;
    const writeGate = new Promise<void>((resolve) => (releaseWrite = resolve));
    let writing = false;
    vi.mocked(dbModule.openUserDb).mockImplementationOnce(async (id) => {
      const db = (await actualDb.openUserDb(id))!;
      return {
        ...db,
        putMany: async (store, values) => {
          if (store === "sessions") {
            writing = true;
            await writeGate;
          }
          return db.putMany(store, values);
        },
      };
    });
    const done = hydrateStorage(user);
    await vi.waitFor(() => expect(writing).toBe(true));
    // An old-version tab writes the key while the migration's write is in flight.
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([session("old-tab"), session("newer")]));
    releaseWrite();
    await done;
    expect(JSON.parse(localStorage.getItem(SESSIONS_KEY)!)).toHaveLength(2);
    // The next load migrates the rest.
    resetStorageForTests();
    await hydrateStorage(user);
    expect(getSessions().map((s) => s.id).sort()).toEqual(["newer", "old-tab"]);
    expect(localStorage.getItem(SESSIONS_KEY)).toBeNull();
  });

  it("a late open for an account that is no longer signed in is ignored", async () => {
    const user = newUser();
    let lateOpen: (() => void) | undefined;
    vi.mocked(dbModule.openUserDb).mockImplementationOnce(async (_id, options) => {
      lateOpen = options?.onLateOpen;
      return null;
    });
    await hydrateStorage(user);
    const other = newUser();
    await hydrateStorage(other);
    lateOpen!();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(storageMode()).toBe("indexeddb");
    expect(hydratedUserId()).toBe(other);
  });

  it("keeps every quiz attempt in IndexedDB (no fallback cap)", async () => {
    await hydrateStorage(newUser());
    for (let i = 0; i < 210; i++) {
      saveQuizAttempt({ sessionId: "a", timestamp: new Date(i).toISOString(), correct: 1, total: 1 });
    }
    expect(getQuizAttempts()).toHaveLength(210);
  });

  it("an edit made while the late migration writes is not overwritten by the migration's older copy", async () => {
    const user = newUser();
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([{ ...session("x", "Del fallback"), updatedAt: "2026-11-01T10:00:00.000Z" }]));
    let lateOpen: (() => void) | undefined;
    vi.mocked(dbModule.openUserDb).mockImplementationOnce(async (_id, options) => {
      lateOpen = options?.onLateOpen;
      return null;
    });
    await hydrateStorage(user);

    // The migration's sessions write is slow and lands after the student's edit.
    let releaseMigration!: () => void;
    const migrationGate = new Promise<void>((resolve) => (releaseMigration = resolve));
    let sessionWrites = 0;
    vi.mocked(dbModule.openUserDb).mockImplementationOnce(async (id) => {
      const db = (await actualDb.openUserDb(id))!;
      return {
        ...db,
        putMany: async (store, values) => {
          if (store === "sessions" && ++sessionWrites === 1) await migrationGate;
          return db.putMany(store, values);
        },
      };
    });
    lateOpen!();
    await vi.waitFor(() => expect(sessionWrites).toBe(1));
    expect(storageMode()).toBe("indexeddb");
    patchSession("x", { title: "Editada después del cambio" });
    await flushStorageWrites();
    releaseMigration();
    await vi.waitFor(() => expect(localStorage.getItem(SESSIONS_KEY)).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 20));

    const db = (await actualDb.openUserDb(user)) as UserDb;
    const stored = await db.getAll<StudySession>("sessions");
    expect(stored.find((r) => r.id === "x")?.title).toBe("Editada después del cambio");
  });

  it("closes the database it opened when the late load is abandoned", async () => {
    const user = newUser();
    let lateOpen: (() => void) | undefined;
    vi.mocked(dbModule.openUserDb).mockImplementationOnce(async (_id, options) => {
      lateOpen = options?.onLateOpen;
      return null;
    });
    await hydrateStorage(user);
    let releaseRead!: () => void;
    const readGate = new Promise<void>((resolve) => (releaseRead = resolve));
    const close = vi.fn();
    vi.mocked(dbModule.openUserDb).mockImplementationOnce(async (id) => {
      const db = (await actualDb.openUserDb(id))!;
      return {
        ...db,
        close: () => {
          close();
          db.close();
        },
        getAll: async <T,>(store: Parameters<UserDb["getAll"]>[0]) => {
          await readGate;
          return db.getAll<T>(store);
        },
      };
    });
    lateOpen!();
    await new Promise((resolve) => setTimeout(resolve, 10));
    // The student signs out while the late load reads.
    resetStorage();
    releaseRead();
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
  });

  it("closes the database it opened when its reads fail", async () => {
    const close = vi.fn();
    vi.mocked(dbModule.openUserDb).mockImplementationOnce(async (id) => {
      const db = (await actualDb.openUserDb(id))!;
      return {
        ...db,
        close: () => {
          close();
          db.close();
        },
        getAll: async () => {
          throw new DOMException("broken", "DataError");
        },
      };
    });
    await expect(hydrateStorage(newUser())).resolves.toBe("localstorage");
    expect(close).toHaveBeenCalled();
  });
});
