/**
 * Application constants — single source of truth for configuration values.
 *
 * Centralizes magic numbers for:
 * - Trial limits (TRIAL_MINUTES)
 * - Spaced repetition intervals (FLASHCARD_INTERVALS)
 * - Quiz accuracy thresholds (QUIZ_ACCURACY_THRESHOLDS)
 * - localStorage storage limits (STORAGE_LIMITS)
 * - Audio upload limits (AUDIO_LIMITS)
 * - Pomodoro timer configuration (POMODORO)
 * - Backend URL resolution (BACKEND_URL)
 */

/** Trial minute limit for AI processing. The app is not free — after this, AI features are blocked until the user subscribes. */
export const TRIAL_MINUTES = 120;

/** Spaced repetition intervals for flashcards in days (SM-2 inspired). */
export const FLASHCARD_INTERVALS = {
  again: 0,
  hard: 1,
  good: 3,
  easy: 7,
} as const;

/** Accuracy thresholds for quiz performance classification. */
export const QUIZ_ACCURACY_THRESHOLDS = {
  excellent: 70,
  good: 50,
} as const;

/** localStorage storage limits to prevent quota errors. */
export const STORAGE_LIMITS = {
  maxImageSizeMB: 5,
  maxTotalSizeMB: 10,
} as const;

/** Throttle interval (ms) for debounced session persistence writes. */
export const PERSIST_THROTTLE_MS = 500;

/** Audio upload limits for the demo deployment. */
export const AUDIO_LIMITS = {
  /** Files up to this size are uploaded as-is; larger ones are decoded and chunked in the browser. */
  PASSTHROUGH_MAX_MB: 3.5,
  /** Longest recording accepted, in minutes (one class, and what the daily quota covers). */
  MAX_DURATION_MIN: 30,
  /** Larger files are refused before decoding (decoding happens in browser memory). */
  ABSOLUTE_MAX_MB: 200,
} as const;

/** Pomodoro timer default durations and round configuration. */
export const POMODORO = {
  FOCUS_MINUTES: 25,
  SHORT_BREAK_MINUTES: 5,
  LONG_BREAK_MINUTES: 15,
  ROUNDS_BEFORE_LONG_BREAK: 4,
} as const;

/**
 * Base URL for the AI endpoints. Empty means same origin: the API lives in
 * this Next.js app under app/api/. Set NEXT_PUBLIC_BACKEND_URL only to point
 * the UI at an API hosted elsewhere.
 */
export const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "";
