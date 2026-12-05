/**
 * The gate waits for Clerk and the account's storage. It must not spin
 * forever when Clerk never loads, and it must drop the previous account's
 * cache when Clerk reports a sign-out.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

let clerk: { isLoaded: boolean; user: { id: string } | null } = { isLoaded: false, user: null };
vi.mock("@clerk/nextjs", () => ({ useUser: () => clerk }));
vi.mock("@/lib/storage-hydrate", () => ({ hydrateStorage: vi.fn(async () => "indexeddb") }));

import { StorageGate } from "@/components/storage-gate";
import { beginHydration, cacheAdopt, hydratedUserId, resetStorageForTests } from "@/lib/storage-cache";

describe("StorageGate", () => {
  beforeEach(() => {
    resetStorageForTests();
    clerk = { isLoaded: false, user: null };
  });
  afterEach(() => {
    vi.useRealTimers();
    resetStorageForTests();
  });

  it("after 10 s without Clerk, says the account could not load and offers a retry", async () => {
    vi.useFakeTimers();
    const reload = vi.fn();
    const original = window.location;
    Object.defineProperty(window, "location", { configurable: true, value: { ...original, reload } });
    try {
      render(<StorageGate>contenido</StorageGate>);
      expect(screen.getByText("Cargando tus clases...")).toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
      });
      expect(screen.getByText("No pudimos cargar tu cuenta")).toBeInTheDocument();
      expect(screen.queryByText("contenido")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
      expect(reload).toHaveBeenCalled();
    } finally {
      Object.defineProperty(window, "location", { configurable: true, value: original });
    }
  });

  it("keeps waiting quietly while Clerk loads within the 10 s", async () => {
    vi.useFakeTimers();
    const { rerender } = render(<StorageGate>contenido</StorageGate>);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    clerk = { isLoaded: true, user: null };
    rerender(<StorageGate>contenido</StorageGate>);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(screen.getByText("contenido")).toBeInTheDocument();
    expect(screen.queryByText("No pudimos cargar tu cuenta")).toBeNull();
  });

  it("drops the previous account's cache when Clerk reports signed-out, and tells subscribers", async () => {
    beginHydration("user-a");
    cacheAdopt("sessions", [{ id: "a-class" }]);
    const seen = vi.fn();
    window.addEventListener("studere:sessions-updated", seen);
    clerk = { isLoaded: true, user: null };
    render(<StorageGate>contenido</StorageGate>);
    expect(hydratedUserId()).toBeNull();
    expect(seen).toHaveBeenCalled();
    window.removeEventListener("studere:sessions-updated", seen);
  });
});
