import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MotionToggle } from "@/components/motion-toggle";
import { MOTION_EVENT, MOTION_KEY } from "@/lib/koi/motion-pref";

function mockReducedMotion(reduce: boolean) {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    matches: reduce && q.includes("prefers-reduced-motion"),
    media: q,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    onchange: null,
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

describe("MotionToggle", () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.motion;
    mockReducedMotion(false);
  });

  it("pauses and resumes the koi, remembered like on the landing", () => {
    render(<MotionToggle />);
    const btn = screen.getByRole("button", { name: "Pausar animaciones" });
    expect(btn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(btn);
    expect(localStorage.getItem(MOTION_KEY)).toBe("paused");
    expect(document.documentElement.dataset.motion).toBe("paused");
    expect(screen.getByRole("button", { name: "Reanudar animaciones" })).toHaveAttribute("aria-pressed", "true");
  });

  it("starts paused when the landing left it paused, and follows the event", () => {
    localStorage.setItem(MOTION_KEY, "paused");
    render(<MotionToggle />);
    expect(screen.getByRole("button", { name: "Reanudar animaciones" })).toBeInTheDocument();
    act(() => {
      localStorage.setItem(MOTION_KEY, "on");
      document.dispatchEvent(new CustomEvent(MOTION_EVENT, { detail: { paused: false } }));
    });
    expect(screen.getByRole("button", { name: "Pausar animaciones" })).toBeInTheDocument();
  });

  it("is not shown with reduced motion, where nothing moves", () => {
    mockReducedMotion(true);
    render(<MotionToggle />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
