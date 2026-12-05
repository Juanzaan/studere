import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard", useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/src/shared/hooks/useStoredSessions", () => ({ useStoredSessions: () => [[]] }));
vi.mock("@/lib/tutorial-context", () => ({ useTutorialContext: () => ({ restartTutorial: vi.fn() }) }));
vi.mock("@/components/tutorial-trigger", () => ({ TutorialTrigger: () => null }));

import { Sidebar } from "@/components/sidebar";

describe("Sidebar collapse", () => {
  beforeEach(() => localStorage.clear());

  it("can be expanded again after loading collapsed", async () => {
    localStorage.setItem("studere.sidebar.collapsed", "true");
    render(<Sidebar />);
    const expand = await screen.findByRole("button", { name: "Expandir menú" });
    fireEvent.click(expand);
    expect(screen.getByRole("button", { name: "Colapsar menú" })).toBeTruthy();
    expect(localStorage.getItem("studere.sidebar.collapsed")).toBe("false");
  });

  it("collapses and expands back", () => {
    render(<Sidebar />);
    fireEvent.click(screen.getByRole("button", { name: "Colapsar menú" }));
    fireEvent.click(screen.getByRole("button", { name: "Expandir menú" }));
    expect(screen.getByRole("button", { name: "Colapsar menú" })).toBeTruthy();
  });
});
