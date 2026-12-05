import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { hydrateStorage } from "@/lib/storage-hydrate";
import { flushStorageWrites, resetStorageForTests } from "@/lib/storage-cache";
import { exportBackup, importBackup } from "@/lib/backup";
import { deleteSession, getSessionById, getSessions, patchSession, upsertSession } from "@/lib/storage";
import { getQuizAttempts, saveQuizAttempt } from "@/lib/analytics-storage";
import type { StudySession } from "@/lib/types";

let userSeq = 0;
function newUser() {
  userSeq += 1;
  return `backup-${Date.now()}-${userSeq}`;
}

function session(id: string, title = `Clase ${id}`): StudySession {
  return {
    id,
    title,
    course: "Física",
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

function asFile(blob: Blob): File {
  return new File([blob], "studere-copia.json", { type: "application/json" });
}

async function tick() {
  // updatedAt has millisecond resolution; make sure the next write is newer.
  await new Promise((resolve) => setTimeout(resolve, 5));
}

describe("backup", () => {
  beforeEach(() => resetStorageForTests());
  afterEach(async () => {
    await flushStorageWrites();
    resetStorageForTests();
  });

  it("round-trips: export, wipe, import gives the same sessions", async () => {
    await hydrateStorage(newUser());
    upsertSession(session("a"));
    upsertSession(session("b"));
    saveQuizAttempt({ sessionId: "a", timestamp: "2026-11-01T10:00:00.000Z", correct: 2, total: 4 });
    const blob = await exportBackup();
    const parsed = JSON.parse(await blob.text());
    expect(parsed).toMatchObject({ version: 1, exportedAt: expect.any(String) });
    expect(parsed.sessions).toHaveLength(2);
    expect(parsed.materias).toEqual([]);
    expect(parsed.attempts).toHaveLength(1);
    const before = getSessions();

    await flushStorageWrites();
    resetStorageForTests();
    await hydrateStorage(newUser());
    expect(getSessions()).toEqual([]);

    await expect(importBackup(asFile(blob))).resolves.toEqual({ added: 2, updated: 0, skipped: 0 });
    expect(getSessions()).toEqual(before);
    expect(getQuizAttempts()).toHaveLength(1);
    // Importing the same copy again changes nothing and duplicates nothing.
    await expect(importBackup(asFile(blob))).resolves.toEqual({ added: 0, updated: 0, skipped: 2 });
    expect(getSessions()).toHaveLength(2);
    expect(getQuizAttempts()).toHaveLength(1);
  });

  it("importing an older copy of a session does not overwrite a newer one", async () => {
    await hydrateStorage(newUser());
    upsertSession(session("a", "Original"));
    const old = await exportBackup();
    await tick();
    patchSession("a", { title: "Editada después" });
    await expect(importBackup(asFile(old))).resolves.toEqual({ added: 0, updated: 0, skipped: 1 });
    expect(getSessionById("a")?.title).toBe("Editada después");
  });

  it("a newer copy updates the session", async () => {
    await hydrateStorage(newUser());
    upsertSession(session("a", "Original"));
    const old = await exportBackup();
    await tick();
    patchSession("a", { title: "Nueva" });
    const newer = await exportBackup();
    await flushStorageWrites();
    resetStorageForTests();
    await hydrateStorage(newUser());
    await expect(importBackup(asFile(old))).resolves.toEqual({ added: 1, updated: 0, skipped: 0 });
    await expect(importBackup(asFile(newer))).resolves.toEqual({ added: 0, updated: 1, skipped: 0 });
    expect(getSessionById("a")?.title).toBe("Nueva");
  });

  it("respects a deletion made after the copy", async () => {
    await hydrateStorage(newUser());
    upsertSession(session("a"));
    const old = await exportBackup();
    await tick();
    deleteSession("a");
    await expect(importBackup(asFile(old))).resolves.toEqual({ added: 0, updated: 0, skipped: 1 });
    expect(getSessionById("a")).toBeNull();
  });

  it("a copy made in localStorage mode imports into IndexedDB once", async () => {
    // No hydrate: the pre-IndexedDB behaviour.
    upsertSession(session("ls"));
    saveQuizAttempt({ sessionId: "ls", timestamp: "2026-11-01T10:00:00.000Z", correct: 1, total: 1 });
    const blob = await exportBackup();
    localStorage.clear();
    await hydrateStorage(newUser());
    await expect(importBackup(asFile(blob))).resolves.toEqual({ added: 1, updated: 0, skipped: 0 });
    await importBackup(asFile(blob));
    expect(getSessions().map((s) => s.id)).toEqual(["ls"]);
    expect(getQuizAttempts()).toHaveLength(1);
  });

  it("rejects a file that is not a Studere copy", async () => {
    await hydrateStorage(newUser());
    const file = new File(["{\"hello\":1}"], "x.json", { type: "application/json" });
    await expect(importBackup(file)).rejects.toThrow();
  });
});
