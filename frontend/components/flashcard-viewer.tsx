"use client";

import { useEffect, useRef, useState } from "react";
import { animate, type AnimationPlaybackControls } from "motion";

const EASE: [number, number, number, number] = [0.23, 1, 0.32, 1];
import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import { Flashcard } from "@/lib/types";
import { saveFlashcardAttempt } from "@/lib/analytics-storage";

import Md from "@/components/lazy-md";

/**
 * Props for the FlashcardViewer component.
 */
type FlashcardViewerProps = {
  /** Array of flashcard objects to display */
  flashcards: Flashcard[];
  /** Session ID for saving attempt analytics */
  sessionId?: string;
  /** Called when all cards in the deck have been reviewed */
  onReviewComplete?: (reviewed: number) => void;
  /** Called to trigger generation of additional flashcards */
  onGenerateMore?: () => void;
  /** Called when the user rates their confidence on a specific card */
  onConfidence?: (cardIndex: number, confidence: Flashcard["confidence"]) => void;
};

const CONFIDENCE_BUTTONS: Array<{ value: NonNullable<Flashcard["confidence"]>; label: string; color: string }> = [
  { value: "again", label: "De nuevo", color: "border-c-red-border bg-c-red-soft text-c-red" },
  { value: "hard", label: "Difícil", color: "border-c-amber-border bg-c-amber-soft text-c-amber" },
  { value: "good", label: "Bien", color: "border-c-blue-border bg-c-blue-soft text-c-blue" },
  { value: "easy", label: "Fácil", color: "border-c-teal-border bg-c-teal-soft text-c-teal" },
];

/**
 * Interactive flashcard viewer with flip animation (Motion), spaced repetition buttons,
 * and slide navigation. Supports keyboard-accessible flip via click.
 *
 * Renders a progress bar (`role="progressbar"`), confidence rating buttons
 * (De nuevo / Difícil / Bien / Fácil) when flipped, and a completion summary.
 *
 * @param {FlashcardViewerProps} props
 */
export function FlashcardViewer({ flashcards, sessionId, onReviewComplete, onGenerateMore, onConfidence }: FlashcardViewerProps) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [maxReached, setMaxReached] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const prevIndexRef = useRef(0);

  useEffect(() => {
    if (index >= flashcards.length && flashcards.length > 0) {
      setIndex(flashcards.length - 1);
    }
  }, [flashcards.length, index]);

  const safeIndex = Math.min(index, flashcards.length - 1);
  const card = flashcards[safeIndex];
  const total = flashcards.length;

  function prev() {
    setFlipped(false);
    setIndex((i) => (i > 0 ? i - 1 : total - 1));
  }

  function next() {
    setFlipped(false);
    // Updater must stay pure — side effects (analytics, completion, progress)
    // are handled in the effects below, which dedupe via `completed`.
    setIndex((i) => (i < total - 1 ? i + 1 : 0));
  }

  // Track max card reached (for the progress bar) + deck completion.
  // Completion fires when navigating forward PAST the last card.
  useEffect(() => {
    const prev = prevIndexRef.current;
    prevIndexRef.current = index;
    setMaxReached((m) => Math.max(m, index));

    if (prev === total - 1 && index === 0 && !completed && total > 0) {
      setCompleted(true);
      setMaxReached(total - 1);
      if (sessionId) {
        saveFlashcardAttempt({
          sessionId,
          timestamp: new Date().toISOString(),
          reviewed: total,
        });
      }
      onReviewComplete?.(total);
    }
  }, [index, total, completed, sessionId, onReviewComplete]);

  const progress = total ? Math.round(((maxReached + 1) / total) * 100) : 0;

  // The flip turns the card edge-on (120ms), swaps the face, then turns it
  // back (180ms). A second click during the first half undoes it from where
  // it is; a click after that finishes the current flip and starts a new one.
  const flip = useRef<{ anim: AnimationPlaybackControls; firstHalf: boolean } | null>(null);
  const handleFlip = () => {
    const el = cardRef.current;
    if (!el) { setFlipped((f) => !f); return; }
    const running = flip.current;
    if (running?.firstHalf) {
      running.anim.stop();
      flip.current = null;
      animate(el, { rotateY: 0 }, { duration: 0.12, ease: EASE });
      return;
    }
    running?.anim.complete();
    const first = animate(el, { rotateY: [0, 90] }, { duration: 0.12, ease: "easeOut" });
    const state = { anim: first, firstHalf: true };
    flip.current = state;
    first.then(() => {
      if (flip.current !== state) return;
      setFlipped((f) => !f);
      state.firstHalf = false;
      state.anim = animate(el, { rotateY: [-90, 0] }, { duration: 0.18, ease: EASE });
      state.anim.then(() => { if (flip.current === state) flip.current = null; });
    });
  };

  const slideIn = (from: number) => {
    const el = cardRef.current;
    if (!el) return;
    flip.current?.anim.stop();
    flip.current = null;
    el.style.opacity = "0";
    animate(el, { x: [from, 0], opacity: [0, 1], rotateY: 0 }, { duration: 0.15, ease: EASE });
  };

  const handleNext = () => { next(); slideIn(12); };
  const handlePrev = () => { prev(); slideIn(-12); };

  useEffect(() => {
    if (cardRef.current) {
      animate(cardRef.current, { y: [8, 0], opacity: [0, 1] }, { duration: 0.25, ease: EASE });
    }
  }, []);

  if (flashcards.length === 0) {
    return (
      <div className="rounded-panel border border-dashed border-c-border bg-c-surface p-8 text-center text-[12px] text-c-muted">
        No hay flashcards para esta sesión.
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Progress */}
      <div className="w-full max-w-xl mx-auto">
        <div className="flex items-center justify-between text-[11px] font-semibold text-c-muted">
          <span>{index + 1} de {total}</span>
          <span>{progress}%</span>
        </div>
        <div className="mt-1.5 h-[3px] w-full overflow-hidden rounded-full bg-c-surface-2" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Progreso de flashcards">
          <div className="h-full origin-left rounded-full bg-c-blue transition-transform duration-200 ease-out-strong" style={{ transform: `scaleX(${progress / 100})` }} />
        </div>
      </div>

      {completed && (
        <div className="w-full max-w-xl mx-auto mt-4 rounded-card border border-c-teal-border bg-c-teal-soft p-4 text-center">
          <p className="text-[12px] font-semibold text-c-teal">¡Deck completo!</p>
          <p className="mt-1 text-[11px] text-c-teal opacity-80">{total} flashcards repasadas. Seguí repasando para reforzar la retención.</p>
        </div>
      )}

      {/* Card */}
      <div className="flex flex-1 items-center justify-center py-8" style={{ perspective: "1000px" }}>
        <button
          onClick={handleFlip}
          data-no-press
          className="group relative w-full max-w-xl cursor-pointer"
          aria-label={flipped ? "Ver pregunta" : "Ver respuesta"}
        >
          <div
            ref={cardRef}
            className="relative min-h-[280px] w-full rounded-panel border border-c-border bg-c-surface-2 p-8 flex flex-col items-center justify-center transition-[border-color,box-shadow] duration-150 hover:border-c-blue-border hover:shadow-xs"
            style={{ transformStyle: "preserve-3d" }}
          >
            <p className="mb-4 text-[9px] font-semibold uppercase tracking-widest text-c-muted">{flipped ? "RESPUESTA" : "PREGUNTA"}</p>
            <div className="text-[15px] font-medium text-c-text text-center leading-relaxed">
              <Md compact>{flipped ? card.answer : card.question}</Md>
            </div>
            {!flipped && <p className="mt-6 text-[10px] text-c-muted">Click para voltear</p>}
          </div>
        </button>
      </div>

      {/* Confidence rating — show only when flipped */}
      {flipped && onConfidence && (
        <div className="flex items-center justify-center gap-2 mt-4">
          {CONFIDENCE_BUTTONS.map((btn) => (
            <button
              key={btn.value}
              onClick={() => {
                onConfidence(safeIndex, btn.value);
                next();
              }}
              className={`rounded-btn border text-[11px] px-3 py-1.5 transition ${btn.color}`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      )}

      {/* Navigation */}
      <div className="flex items-center justify-center gap-3 mt-6">
        <button
          onClick={handlePrev}
          className="flex h-9 w-9 items-center justify-center rounded-btn border border-c-border text-c-muted hover:bg-c-surface-2"
          aria-label="Anterior"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <button
          onClick={() => {
            setFlipped(false);
            setIndex(0);
            setCompleted(false);
            setMaxReached(0);
            prevIndexRef.current = 0;
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-btn border border-c-border text-[11px] text-c-muted hover:bg-c-surface-2"
          aria-label="Reiniciar"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reiniciar
        </button>
        <button
          onClick={handleNext}
          className="flex h-9 w-9 items-center justify-center rounded-btn border border-c-border text-c-muted hover:bg-c-surface-2"
          aria-label="Siguiente"
        >
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {onGenerateMore && (
        <div className="mt-4 text-center">
          <button
            onClick={onGenerateMore}
            className="bg-c-blue-soft border border-c-blue-border text-c-blue rounded-btn text-[11px] px-3 py-1.5"
          >
            + Generar más flashcards
          </button>
        </div>
      )}
    </div>
  );
}
