import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import type { Materia } from "@/lib/materia-types";

vi.mock("next/navigation", () => ({ usePathname: () => "/materias/m-fis", useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/src/shared/hooks/useStoredSessions", () => ({ useStoredSessions: () => [[]] }));
vi.mock("@/lib/tutorial-context", () => ({ useTutorialContext: () => ({ restartTutorial: vi.fn() }) }));
vi.mock("@/components/tutorial-trigger", () => ({ TutorialTrigger: () => null }));

const year = new Date().getFullYear();
const month = new Date().getMonth();
const current = month <= 6 ? "1" : "2";
const other = month <= 6 ? "2" : "1";
const m = (id: string, name: string, semester: Materia["semester"]): Materia => ({
  id, name, semester, createdAt: "", updatedAt: "", topics: [], weeks: [], bibliography: [],
});
const MATERIAS = [
  m("m-fis", "Física I", { year, period: current }),
  m("course:algebra", "Álgebra", { year, period: "anual" }),
  m("m-old", "Química", { year: year - 1, period: other }),
];
vi.mock("@/src/shared/hooks/useMaterias", () => ({ useMaterias: () => MATERIAS }));

import { Sidebar } from "@/components/sidebar";

describe("Sidebar materias", () => {
  beforeEach(() => localStorage.clear());

  it("lists this semester's materias above Recientes, with Ver todas and Nueva", () => {
    render(<Sidebar />);
    const section = screen.getByRole("navigation", { name: "Materias" });
    const links = within(section).getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")]);
    expect(links).toEqual([
      ["Física I", "/materias/m-fis"],
      ["Álgebra", "/materias/course%3Aalgebra"],
      ["Ver todas", "/materias"],
    ]);
    expect(within(section).getByRole("link", { name: "Física I" })).toHaveAttribute("aria-current", "page");
    expect(within(section).getByRole("button", { name: "Nueva materia" })).toBeInTheDocument();
    // Above Recientes in document order.
    const recientes = screen.getByText("Recientes");
    expect(section.compareDocumentPosition(recientes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("opens the new materia dialog", () => {
    render(<Sidebar />);
    fireEvent.click(screen.getByRole("button", { name: "Nueva materia" }));
    expect(screen.getByRole("dialog", { name: "Nueva materia" })).toBeInTheDocument();
  });

  it("collapsed, shows one Materias icon with a title", () => {
    localStorage.setItem("studere.sidebar.collapsed", "true");
    render(<Sidebar />);
    const link = screen.getByRole("link", { name: "Materias" });
    expect(link).toHaveAttribute("href", "/materias");
    expect(link).toHaveAttribute("title", "Materias");
    expect(screen.queryByText("Física I")).toBeNull();
    expect(screen.getByRole("button", { name: "Expandir menú" })).toBeInTheDocument();
  });
});
