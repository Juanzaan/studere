"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import gsap from "gsap";
import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import { Flashcard } from "@/lib/types";
import { saveFlashcardAttempt } from "@/lib/analytics-storage";

const Md = dynamic(() => import("@/components/md-renderer"), {
  ssr: false,
  loading: () => <span className="text-[11px] text-c-muted">…</span>,
});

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
 * Interactive flashcard viewer with flip animation (GSAP), spaced repetition buttons,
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

  if (flashcards.length === 0) {
    return (
      <div className="rounded-panel border border-dashed border-c-border bg-c-surface p-8 text-center text-[12px] text-c-muted">
        No hay flashcards para esta sesion.
      </div>
    );
  }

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

  const progress = Math.round(((maxReached + 1) / total) * 100);

  const flipTl = useRef<gsap.core.Timeline | null>(null);
  const handleFlip = () => {
    if (!cardRef.current) { setFlipped((f) => !f); return; }
    // A second click before the card is edge-on reverses the first flip
    // (two clicks = back where you started); after it, a new flip starts.
    const running = flipTl.current;
    if (running?.isActive() && running.progress() < 0.4) { running.reverse(); flipTl.current = null; return; }
    running?.progress(1);
    flipTl.current = gsap.timeline()
      .to(cardRef.current, { rotateY: 90, duration: 0.12, ease: "power1.out" })
      .call(() => setFlipped((f) => !f))
      .fromTo(cardRef.current, { rotateY: -90 }, { rotateY: 0, duration: 0.18, ease: "cubic-bezier(0.23, 1, 0.32, 1)", immediateRender: false });
  };

  const handleNext = () => {
    if (!cardRef.current) { next(); return; }
    next();
    gsap.fromTo(cardRef.current, { x: 12, opacity: 0, rotateY: 0 }, { x: 0, opacity: 1, duration: 0.15, ease: "cubic-bezier(0.23, 1, 0.32, 1)", overwrite: true });
  };

  const handlePrev = () => {
    if (!cardRef.current) { prev(); return; }
    prev();
    gsap.fromTo(cardRef.current, { x: -12, opacity: 0, rotateY: 0 }, { x: 0, opacity: 1, duration: 0.15, ease: "cubic-bezier(0.23, 1, 0.32, 1)", overwrite: true });
  };

  useEffect(() => {
    if (cardRef.current) {
      gsap.fromTo(cardRef.current,
        { y: 8, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.25, ease: "cubic-bezier(0.23, 1, 0.32, 1)" }
      );
    }
  }, []);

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
          className="group relative w-full max-w-xl cursor-pointer"
          aria-label={flipped ? "Ver pregunta" : "Ver respuesta"}
        >
          <div
            ref={cardRef}
            className="relative min-h-[280px] w-full rounded-panel border border-c-border bg-c-surface-2 p-8 flex flex-col items-center justify-center transition-[border-color,box-shadow] duration-150 hover:border-c-blue-border hover:shadow-sm"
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
              className={`rounded-btn border text-[11px] px-3 py-1.5 transition focus-visible:outline-none ${btn.color}`}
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
