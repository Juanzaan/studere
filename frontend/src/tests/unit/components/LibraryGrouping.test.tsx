import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/library" }));
vi.mock("@/components/backup-controls", () => ({ BackupControls: () => null }));

import { LibraryPage } from "@/components/library-page";
import { saveMateria } from "@/lib/materias";
import { STORAGE_KEY } from "@/lib/storage";
import { resetStorageForTests } from "@/lib/storage-cache";
import { createTestSession } from "../../../../e2e/fixtures/session-fixture";

describe("Library grouped by materia", () => {
  beforeEach(() => {
    resetStorageForTests();
    localStorage.clear();
  });

  it("groups classes under their materia, with Sin materia last", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        createTestSession({ id: "a", title: "Leyes de Newton", course: "Física I" }),
        createTestSession({ id: "b", title: "Clase suelta", course: "" }),
        createTestSession({ id: "c", title: "Matrices", course: "Álgebra" }),
      ]),
    );
    saveMateria({
      id: "course:fisica i", name: "Física I", semester: { year: 2026, period: "2" },
      createdAt: "", updatedAt: "", topics: [], weeks: [], bibliography: [],
    });
    render(<LibraryPage />);
    fireEvent.click(screen.getByRole("button", { name: "Por materia" }));

    expect(screen.getAllByRole("region")).toHaveLength(3);
    const fisica = screen.getByRole("region", { name: /Física I/ });
    expect(within(fisica).getByText("Leyes de Newton")).toBeInTheDocument();
    expect(within(fisica).getByRole("link", { name: "Física I" })).toHaveAttribute("href", "/materias/course%3Afisica%20i");
    const loose = screen.getByRole("region", { name: /Sin materia/ });
    expect(within(loose).getByText("Clase suelta")).toBeInTheDocument();
    expect(within(loose).queryByText("Matrices")).toBeNull();
    // Sin materia is the last group.
    expect(screen.getAllByRole("region").at(-1)).toBe(loose);
  });
});
