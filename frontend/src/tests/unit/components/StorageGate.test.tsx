/**
 * The gate waits for Clerk and the account's storage. It must not spin
 * forever when Clerk never loads, and it must drop the previous account's
 * cache when Clerk reports a sign-out.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLayoutEffect } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";

let clerk: { isLoaded: boolean; user: { id: string } | null } = { isLoaded: false, user: null };
vi.mock("@clerk/nextjs", () => ({ useUser: () => clerk }));
vi.mock("@/lib/storage-hydrate", () => ({ hydrateStorage: vi.fn(async () => "indexeddb") }));

import { StorageGate } from "@/components/storage-gate";
import { hydrateStorage } from "@/lib/storage-hydrate";
import { beginHydration, cacheAdopt, hydratedUserId, resetStorageForTests } from "@/lib/storage-cache";

/** Records, in a layout effect (before paint), whose data the cache holds. */
function Probe({ seen }: { seen: (string | null)[] }) {
  useLayoutEffect(() => {
    seen.push(hydratedUserId());
  });
  return null;
}

describe("StorageGate", () => {
  beforeEach(() => {
    resetStorageForTests();
    clerk = { isLoaded: false, user: null };
    vi.mocked(hydrateStorage).mockReset();
    vi.mocked(hydrateStorage).mockImplementation(async () => "indexeddb");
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

  it("after signing out and back in, waits for the new hydration instead of showing the children early", async () => {
    clerk = { isLoaded: true, user: { id: "user-a" } };
    const { rerender } = render(<StorageGate>contenido</StorageGate>);
    expect(await screen.findByText("contenido")).toBeInTheDocument();

    clerk = { isLoaded: true, user: null };
    rerender(<StorageGate>contenido</StorageGate>);

    // The second hydration never finishes: the children must not show meanwhile.
    vi.mocked(hydrateStorage).mockImplementation(() => new Promise(() => {}));
    clerk = { isLoaded: true, user: { id: "user-a" } };
    rerender(<StorageGate>contenido</StorageGate>);
    await act(async () => {});
    expect(screen.queryByText("contenido")).toBeNull();
    expect(screen.getByText("Cargando tus clases...")).toBeInTheDocument();
  });

  it("an account switch clears the previous account's cache before paint", async () => {
    vi.mocked(hydrateStorage).mockImplementation((userId: string) => {
      beginHydration(userId);
      return new Promise(() => {});
    });
    clerk = { isLoaded: true, user: { id: "user-a" } };
    const seen: (string | null)[] = [];
    const { rerender } = render(
      <>
        <StorageGate>contenido</StorageGate>
        <Probe seen={seen} />
      </>,
    );
    expect(hydratedUserId()).toBe("user-a");
    clerk = { isLoaded: true, user: { id: "user-b" } };
    rerender(
      <>
        <StorageGate>contenido</StorageGate>
        <Probe seen={seen} />
      </>,
    );
    // The layout effect of a component after the gate runs before paint.
    expect(seen.at(-1)).toBe("user-b");
  });

  it("a sign-out clears the cache before paint", () => {
    beginHydration("user-a");
    cacheAdopt("sessions", [{ id: "a-class" }]);
    clerk = { isLoaded: true, user: null };
    const seen: (string | null)[] = [];
    render(
      <>
        <StorageGate>contenido</StorageGate>
        <Probe seen={seen} />
      </>,
    );
    expect(seen[0]).toBeNull();
  });
});
