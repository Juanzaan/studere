"use client";

import { useSyncExternalStore } from "react";
import { MOTION_EVENT, prefersReducedMotion, readMotionPaused, setMotionPaused } from "@/lib/koi/motion-pref";

/** The landing's pixel koi, as the switch's icon. */
function KoiIcon() {
  return (
    <svg viewBox="0 0 22 12" aria-hidden="true" shapeRendering="crispEdges" className="block h-3 w-[22px]">
      <path fill="#B8741F" d="M4 4h2v4H4zM6 2h8v8H6zM14 4h2v4h-2zM16 2h2v2h-2zM16 8h2v2h-2zM18 0h2v2h-2zM18 10h2v2h-2z" />
      <path fill="#F4EFE6" d="M8 4h2v2H8z" />
      <path fill="#1F1A15" d="M12 6h2v2h-2z" />
    </svg>
  );
}

function subscribeMotion(onChange: () => void) {
  document.addEventListener(MOTION_EVENT, onChange);
  addEventListener("storage", onChange);
  return () => {
    document.removeEventListener(MOTION_EVENT, onChange);
    removeEventListener("storage", onChange);
  };
}

function subscribeReduced(onChange: () => void) {
  const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  mq?.addEventListener?.("change", onChange);
  return () => mq?.removeEventListener?.("change", onChange);
}

/**
 * "Pausar animaciones": the same switch as the landing (same key, same
 * `<html data-motion>`, same event). `bar` is the icon button in the app's
 * top bar; `floating` is the landing's pill, for pages without the app shell.
 * Not rendered with reduced motion, where there is nothing to pause.
 */
export function MotionToggle({ variant = "bar", dark = false }: { variant?: "bar" | "floating"; /** On the always-dark auth pages. */ dark?: boolean }) {
  const paused = useSyncExternalStore(subscribeMotion, readMotionPaused, () => false);
  const reduced = useSyncExternalStore(subscribeReduced, prefersReducedMotion, () => false);

  if (reduced) return null;
  const label = paused ? "Reanudar animaciones" : "Pausar animaciones";
  const toggle = () => setMotionPaused(!paused);

  if (variant === "floating") {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-pressed={!!paused}
        className={`fixed bottom-3 right-3 z-30 inline-flex motion-reduce:hidden h-11 w-11 items-center justify-center gap-2 rounded-full border text-[13px] font-medium transition-colors sm:bottom-4 sm:right-4 sm:h-auto sm:w-auto sm:py-2 sm:pl-2.5 sm:pr-3 ${
          dark
            ? "border-[rgba(242,230,212,0.22)] bg-[#2c261f]/90 text-[#a89b8c] hover:text-[#f2e6d4]"
            : "border-c-border bg-c-surface/90 text-c-muted hover:text-c-text"
        }`}
      >
        <KoiIcon />
        <span className="sr-only sm:not-sr-only">{label}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={!!paused}
      aria-label={label}
      title={label}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-btn border border-c-border transition-colors motion-reduce:hidden hover:bg-c-surface-2 lg:h-8 lg:w-8 ${paused ? "opacity-50" : ""}`}
    >
      <KoiIcon />
    </button>
  );
}
