"use client";

import { RotateCcw } from "lucide-react";

// Kept apart from tutorial-overlay.tsx so the app shell can check and reset
// the tutorial without loading the overlay itself (it loads on first visit).

const STORAGE_KEY = "studere.tutorial.completed";

/** Check if the tutorial has been completed before */
export function isTutorialCompleted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

/** Mark the tutorial as completed */
export function markTutorialCompleted(): void {
  try {
    localStorage.setItem(STORAGE_KEY, "true");
  } catch {
    // localStorage not available
  }
}

/** Reset the tutorial completion flag (for re-launch) */
export function resetTutorialCompleted(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // localStorage not available
  }
}

// ─── Tutorial trigger button (for sidebar / settings) ──────────────────────

interface TutorialTriggerProps {
  /** Called to restart the tutorial */
  onRestart: () => void;
  /** Compact mode for collapsed sidebar */
  compact?: boolean;
}

export function TutorialTrigger({ onRestart, compact }: TutorialTriggerProps) {
  return (
    <button
      onClick={() => {
        resetTutorialCompleted();
        onRestart();
      }}
      title={compact ? "Reiniciar tutorial" : undefined}
      aria-label="Reiniciar tutorial de bienvenida"
      className={`flex items-center rounded-input text-c-muted transition-colors hover:bg-c-surface-2 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring ${
        compact
          ? "mx-auto h-[34px] w-[34px] justify-center"
          : "w-full gap-[9px] px-[10px] py-[6px]"
      }`}
    >
      <RotateCcw className="h-[14px] w-[14px] shrink-0" />
      {!compact && <span className="text-[12px]">Tutorial</span>}
    </button>
  );
}
