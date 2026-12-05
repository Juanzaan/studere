/**
 * The "Pausar animaciones" switch, shared with the landing (`public/landing.html`):
 * the same localStorage key, the same `<html data-motion="paused">` and the
 * same `studere:motion` event, so pausing on one side pauses the other.
 */

export const MOTION_KEY = "studere-motion";
export const MOTION_EVENT = "studere:motion";

export function readMotionPaused(): boolean {
  try {
    return localStorage.getItem(MOTION_KEY) === "paused";
  } catch {
    return false;
  }
}

/** Marks `<html>` without storing or announcing anything. */
export function applyMotionPaused(paused: boolean): void {
  const root = document.documentElement;
  if (paused) root.dataset.motion = "paused";
  else delete root.dataset.motion;
}

/** Stores the choice, marks `<html>` and tells every listener. */
export function setMotionPaused(paused: boolean): void {
  try {
    localStorage.setItem(MOTION_KEY, paused ? "paused" : "on");
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  applyMotionPaused(paused);
  document.dispatchEvent(new CustomEvent(MOTION_EVENT, { detail: { paused } }));
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}
