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

  it("on phones scrolls nav, Materias and Recientes together and keeps the footer outside", () => {
    render(<Sidebar />);
    const scroll = document.querySelector<HTMLElement>("[data-sidebar-scroll]");
    expect(scroll).not.toBeNull();
    expect(scroll!.className).toMatch(/overflow-y-auto/);
    expect(scroll!.className).toMatch(/flex-1/);
    expect(scroll!.className).toMatch(/min-h-0/);
    expect(scroll!.contains(document.getElementById("navigation"))).toBe(true);
    expect(scroll!.contains(screen.getByRole("navigation", { name: "Materias" }))).toBe(true);
    expect(scroll!.contains(screen.getByText("Recientes"))).toBe(true);
    // The footer stays reachable below the scroll area.
    const footerLink = screen.getByRole("link", { name: /Integraciones/ });
    expect(scroll!.contains(footerLink)).toBe(false);
    // Only one scroll area below lg: the Recientes list scrolls on its own only on desktop.
    expect(scroll!.querySelectorAll(".overflow-y-auto")).toHaveLength(0);
  });

  it("on desktop scrolls Recientes first; the wrapper scrolls only when nav and Materias do not fit", () => {
    render(<Sidebar />);
    const scroll = document.querySelector<HTMLElement>("[data-sidebar-scroll]")!;
    // The wrapper keeps its scroll at lg too (short desktop windows), so
    // nothing ever spills over the footer...
    expect(scroll.className.split(/\s+/)).toContain("overflow-y-auto");
    expect(scroll.className).not.toMatch(/lg:overflow-visible/);
    // ...while the Recientes list shrinks to the remaining height and scrolls first.
    const recent = document.querySelector<HTMLElement>("[data-sidebar-recent]");
    expect(recent).not.toBeNull();
    // The "Recientes" label stays put above the list, as before.
    expect(recent!.contains(screen.getByText("Recientes"))).toBe(false);
    const classes = recent!.className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(["flex-1", "lg:min-h-0", "lg:overflow-y-auto"]));
    expect(recent!.contains(document.getElementById("navigation"))).toBe(false);
    expect(recent!.contains(screen.getByRole("navigation", { name: "Materias" }))).toBe(false);
  });
});
