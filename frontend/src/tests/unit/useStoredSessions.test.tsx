import { describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";

let current = [{ id: "a", materiaId: "course:fisica" }];
vi.mock("@/lib/storage", () => ({
  getSessions: () => current,
  SESSIONS_UPDATED_EVENT: "test:sessions",
  MATERIAS_UPDATED_EVENT: "test:materias",
}));

import { useStoredSessions } from "@/src/shared/hooks/useStoredSessions";

describe("useStoredSessions", () => {
  it("re-reads the sessions after a sessions write", () => {
    const { result } = renderHook(() => useStoredSessions());
    current = [{ id: "b", materiaId: "" }];
    act(() => {
      window.dispatchEvent(new Event("test:sessions"));
    });
    expect(result.current[0]).toEqual(current);
  });

  it("re-reads the sessions after a materia-only write (classes resolve through materias)", () => {
    const { result } = renderHook(() => useStoredSessions());
    current = [{ id: "a", materiaId: "m_new" }];
    act(() => {
      window.dispatchEvent(new Event("test:materias"));
    });
    expect(result.current[0]).toEqual(current);
  });
});
