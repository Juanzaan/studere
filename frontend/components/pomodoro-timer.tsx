"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { POMODORO } from "@/lib/constants";
import { Pause, Play, SkipForward, X } from "lucide-react";

/**
 * Pomodoro timer bar — shown during focus mode in session detail.
 *
 * Manages timed focus sessions with short/long breaks, browser notifications,
 * and persistent state via localStorage (survives page refresh).
 *
 * Modes: focus (25min), short-break (5min), long-break (15min).
 * After {@link POMODORO.ROUNDS_BEFORE_LONG_BREAK} focus rounds, suggests a long break.
 */

type TimerMode = "focus" | "short-break" | "long-break";

/** Props for the PomodoroTimer component. */
interface PomodoroTimerProps {
  /** Callback to exit focus mode and return to normal session view. */
  onExit: () => void;
}

const STORAGE_KEY = "studere.pomodoro-state";

/** Get the total minutes for a given timer mode from POMODORO constants. */
function modeMinutes(mode: TimerMode): number {
  switch (mode) {
    case "focus":
      return POMODORO.FOCUS_MINUTES;
    case "short-break":
      return POMODORO.SHORT_BREAK_MINUTES;
    case "long-break":
      return POMODORO.LONG_BREAK_MINUTES;
    default:
      return POMODORO.FOCUS_MINUTES;
  }
}

/** Human-readable label for each timer mode. */
function modeLabel(mode: TimerMode): string {
  switch (mode) {
    case "focus":
      return "Foco profundo";
    case "short-break":
      return "Descanso corto";
    case "long-break":
      return "Descanso largo";
    default:
      return "Foco profundo";
  }
}

/** Return themed Tailwind classes for each timer mode (blue for focus, amber for breaks). */
function modeColor(mode: TimerMode): { bg: string; text: string; bar: string; border: string; track: string } {
  switch (mode) {
    case "focus":
      return {
        bg: "bg-c-blue-soft",
        text: "text-c-blue",
        bar: "bg-c-blue",
        border: "border-c-blue-border",
        track: "bg-c-surface-2",
      };
    case "short-break":
    case "long-break":
      return {
        bg: "bg-c-amber-soft",
        text: "text-c-amber",
        bar: "bg-c-amber",
        border: "border-c-amber-border",
        track: "bg-c-amber-soft",
      };
  }
}

interface TimerState {
  mode: TimerMode;
  secondsLeft: number;
  isRunning: boolean;
  round: number;
  endTime?: number;
}

/** Persist timer state to localStorage. */
function saveState(state: TimerState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

/** Load persisted timer state from localStorage. Returns null if missing or corrupt. */
function loadState(): TimerState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as TimerState;
  } catch {
    return null;
  }
}

/** Format seconds as MM:SS with leading zeros. */
function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * Pomodoro timer with localStorage persistence and browser notifications.
 *
 * @param {PomodoroTimerProps} props
 * @param {() => void} props.onExit - Callback to exit focus mode
 */
export function PomodoroTimer({ onExit }: PomodoroTimerProps) {
  // Read the saved timer once, on mount; later renders reuse it.
  const [initial] = useState(() => {
    const saved = loadState();
    const mode: TimerMode = saved?.mode ?? "focus";
    let seconds = modeMinutes(mode) * 60;
    if (saved?.endTime && saved.isRunning) {
      // A running timer resumes from the time that passed while it was closed.
      seconds = Math.max(0, Math.ceil((saved.endTime - Date.now()) / 1000));
    } else if (saved?.secondsLeft != null) {
      seconds = saved.secondsLeft;
    }
    return { mode, seconds, round: saved?.round ?? 1, isRunning: saved?.isRunning ?? false, endTime: saved?.endTime ?? null };
  });

  const [mode, setMode] = useState<TimerMode>(initial.mode);
  const [secondsLeft, setSecondsLeft] = useState(initial.seconds);
  const [isRunning, setIsRunning] = useState(initial.isRunning);
  const [round, setRound] = useState(initial.round);
  const [notified, setNotified] = useState(false);

  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const endTimeRef = useRef<number | null>(initial.endTime);

  const totalSeconds = modeMinutes(mode) * 60;
  const colors = modeColor(mode);

  const getNextMode = useCallback((prevMode: TimerMode, currentRound: number): { mode: TimerMode; round: number } => {
    if (prevMode === "focus") {
      if (currentRound >= POMODORO.ROUNDS_BEFORE_LONG_BREAK) {
        return { mode: "long-break", round: 1 };
      }
      return { mode: "short-break", round: currentRound };
    }
    if (prevMode === "short-break") {
      return { mode: "focus", round: currentRound + 1 };
    }
    return { mode: "focus", round: 1 };
  }, []);

  const tick = useCallback(() => {
    setSecondsLeft(() => {
      // Recompute from wall clock when possible so background-tab timer
      // throttling cannot make the countdown drift behind real time.
      if (endTimeRef.current) {
        const remaining = Math.ceil((endTimeRef.current - Date.now()) / 1000);
        return Math.max(0, remaining);
      }
      return 0;
    });
  }, []);

  // Handle timer hitting 0 — fire the notification once
  useEffect(() => {
    if (secondsLeft === 0 && isRunning && !notified) {
      setNotified(true);
      // Send browser notification if permitted
      if (typeof window !== "undefined" && "Notification" in window) {
        if (Notification.permission === "granted") {
          const title = mode === "focus" ? "\u00a1Tiempo! Tom\u00e1 un descanso \ud83c\udf89" : "\u00a1Descanso terminado! A estudiar \ud83d\udcda";
          new Notification(title);
        }
      }
    }
  }, [secondsLeft, isRunning, notified, mode]);

  // Auto-advance shortly after the timer hits 0 (separate effect: the
  // notification effect above changes `notified`, which would otherwise
  // cancel this timeout via its cleanup before it can fire).
  useEffect(() => {
    if (!notified) return;

    const timeout = setTimeout(() => {
      const next = getNextMode(mode, round);
      const nextSeconds = modeMinutes(next.mode) * 60;

      setMode(next.mode);
      setRound(next.round);
      setSecondsLeft(nextSeconds);
      setIsRunning(false);
      endTimeRef.current = null;
      setNotified(false);
      saveState({
        mode: next.mode,
        secondsLeft: nextSeconds,
        isRunning: false,
        round: next.round,
      });
    }, 1500);

    return () => clearTimeout(timeout);
  }, [notified, getNextMode, mode, round]);

  // Interval management
  useEffect(() => {
    if (isRunning && secondsLeft > 0) {
      intervalRef.current = setInterval(tick, 1000);
      if (!endTimeRef.current) {
        endTimeRef.current = Date.now() + secondsLeft * 1000;
      }
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      endTimeRef.current = null;
    }
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [isRunning, tick]);

  // Persist state changes
  useEffect(() => {
    const state: TimerState = {
      mode,
      secondsLeft,
      isRunning,
      round,
      endTime: endTimeRef.current ?? undefined,
    };
    saveState(state);
  }, [mode, secondsLeft, isRunning, round]);

  // Leaving focus mode pauses the timer where it was instead of resetting it:
  // coming back resumes the same Pomodoro and round.
  useEffect(() => {
    return () => {
      const stored = loadState();
      if (!stored) return;
      if (stored.isRunning && stored.endTime) {
        saveState({
          ...stored,
          isRunning: false,
          secondsLeft: Math.max(0, Math.round((stored.endTime - Date.now()) / 1000)),
          endTime: undefined,
        });
      }
    };
  }, []);

  const handlePlayPause = useCallback(() => {
    if (!isRunning) {
      // Request notification permission on first play
      if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
        Notification.requestPermission();
      }
      endTimeRef.current = Date.now() + secondsLeft * 1000;
    } else {
      endTimeRef.current = null;
    }
    setIsRunning((r) => !r);
  }, [isRunning, secondsLeft]);

  const handleSkip = useCallback(() => {
    // Compute the target mode synchronously from the CURRENT state so the
    // reset duration always matches the displayed mode (the old code used
    // the stale render-closure mode and saved a stale snapshot).
    const next = getNextMode(mode, round);
    const nextSeconds = modeMinutes(next.mode) * 60;
    setMode(next.mode);
    setRound(next.round);
    setSecondsLeft(nextSeconds);
    setIsRunning(false);
    endTimeRef.current = null;
    setNotified(false);
    saveState({
      mode: next.mode,
      secondsLeft: nextSeconds,
      isRunning: false,
      round: next.round,
    });
  }, [getNextMode, mode, round]);

  const progress = totalSeconds > 0 ? ((totalSeconds - secondsLeft) / totalSeconds) * 100 : 0;

  const isFocus = mode === "focus";

  return (
    <div className={`sticky top-0 z-30 border-b ${colors.bg} ${colors.border}`}>
      <div className="flex items-center justify-between px-4 py-2">
        {/* Left: Timer + label */}
        <div className="flex flex-col">
          <span className={`text-[18px] font-bold leading-tight tabular-nums ${colors.text}`}>
            {formatTime(secondsLeft)}
          </span>
          <span className="text-[10px] text-c-muted">
            Pomodoro {round}/{POMODORO.ROUNDS_BEFORE_LONG_BREAK} · {modeLabel(mode)}
          </span>
        </div>

        {/* Center: Round indicators */}
        <div className="flex items-center gap-1.5">
          {Array.from({ length: POMODORO.ROUNDS_BEFORE_LONG_BREAK }).map((_, i) => (
            <div
              key={i}
              className={`h-2 w-2 rounded-full ${
                i < round
                  ? isFocus
                    ? "bg-c-blue"
                    : "bg-c-amber"
                  : "border border-c-border bg-c-surface-2"
              }`}
            />
          ))}
        </div>

        {/* Right: Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={handlePlayPause}
            className={`inline-flex items-center gap-1.5 rounded-btn border px-3 py-1.5 text-[11px] transition hover:opacity-80 focus-visible:outline-hidden ${
              isRunning
                ? "border-c-border text-c-muted"
                : `border-c-blue-border ${colors.text}`
            }`}
          >
            {isRunning ? <Pause className="h-3 w-3" aria-hidden="true" /> : <Play className="h-3 w-3" aria-hidden="true" />}
            {isRunning ? "Pausar" : secondsLeft < totalSeconds ? "Reanudar" : "Iniciar"}
          </button>
          <button
            onClick={handleSkip}
            className="inline-flex items-center gap-1.5 rounded-btn border border-c-border px-3 py-1.5 text-[11px] text-c-muted transition hover:bg-c-surface-2"
          >
            <SkipForward className="h-3 w-3" aria-hidden="true" />
            Saltar
          </button>
          {onExit && (
            <button
              onClick={onExit}
              className="inline-flex items-center gap-1.5 rounded-btn border border-c-border px-3 py-1.5 text-[11px] text-c-muted transition hover:bg-c-surface-2"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              Salir del modo foco
            </button>
          )}
        </div>
      </div>

      {/* Progress bar */}
      <div className={`h-0.5 w-full ${colors.track}`}>
        <div
          className={`h-0.5 w-full origin-left transition-transform duration-1000 ease-linear ${colors.bar}`}
          style={{ transform: `scaleX(${progress / 100})` }}
        />
      </div>
    </div>
  );
}
