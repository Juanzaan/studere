/**
 * The toast for a failed background save must not send the student to
 * reload: before the pending queue, a reload threw the unsaved change away.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/" }));

import { storageWriteFailedMessage } from "@/components/app-shell";

describe("storageWriteFailedMessage", () => {
  it("says a queued change is kept and finishes on the next visit, without asking to reload", () => {
    const text = storageWriteFailedMessage(true);
    expect(text).not.toMatch(/recarg/i);
    expect(text).toMatch(/próxima vez que abras Studere/);
  });

  it("asks to export before closing or reloading when the change could not be kept", () => {
    const text = storageWriteFailedMessage(false);
    expect(text).toMatch(/exportá una copia/);
    expect(text).toMatch(/antes de cerrar o recargar/i);
  });
});
