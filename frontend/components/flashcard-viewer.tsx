"use client";

import { useEffect, useRef, useState } from "react";
import { animate, type AnimationPlaybackControls } from "motion";

const EASE: [number, number, number, number] = [0.23, 1, 0.32, 1];
import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import { Flashcard } from "@/lib/types";
import { itemId } from "@/lib/item-ids";
import { saveFlashcardAttempt, saveItemAttempt } from "@/lib/analytics-storage";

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
  // Cards whose answer was shown: the progress counts these, not cards passed.
  const [revealed, setRevealed] = useState<Set<number>>(() => new Set());
  const cardRef = useRef<HTMLDivElement>(null);
  const cardButtonRef = useRef<HTMLButtonElement>(null);
  const prevIndexRef = useRef(0);
  // Cards shown at least once; the deck is complete only after all of them.
  const visitedRef = useRef<Set<number>>(new Set([0]));
  const movedForwardRef = useRef(false);
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
  const swipedRef = useRef(false);
  // The order cards are shown in, as indexes into `flashcards`. A card rated
  // "De nuevo" comes back a few cards later, one rated "Difícil" at the end.
  const [deck, setDeck] = useState<number[]>(() => flashcards.map((_, i) => i));
  const [returnNote, setReturnNote] = useState("");

  // New cards (generated more) join the deck; removed ones leave it.
  useEffect(() => {
    setDeck((d) => {
      const kept = d.filter((i) => i < flashcards.length);
      const present = new Set(kept);
      const added = flashcards.map((_, i) => i).filter((i) => !present.has(i));
      return added.length || kept.length !== d.length ? [...kept, ...added] : d;
    });
  }, [flashcards]);

  useEffect(() => {
    if (index >= deck.length && deck.length > 0) {
      setIndex(deck.length - 1);
    }
  }, [deck.length, index]);

  const total = deck.length;
  const safeIndex = Math.max(0, Math.min(index, total - 1));
  const cardIndex = deck[safeIndex] ?? 0;
  const card = flashcards[cardIndex];

  /** Put the current card back in the deck, unless it already comes back. */
  function requeue(confidence: Flashcard["confidence"]): number {
    if (confidence !== "again" && confidence !== "hard") {
      setReturnNote("");
      return deck.length;
    }
    if (deck.slice(safeIndex + 1).includes(cardIndex)) return deck.length;
    const at = confidence === "again" ? Math.min(safeIndex + 4, deck.length) : deck.length;
    setDeck((d) => [...d.slice(0, at), cardIndex, ...d.slice(at)]);
    setReturnNote(confidence === "again" ? "La anterior vuelve en unas tarjetas." : "La anterior vuelve al final del mazo.");
    return deck.length + 1;
  }

  function prev() {
    movedForwardRef.current = false;
    setFlipped(false);
    setIndex((i) => (i > 0 ? i - 1 : total - 1));
  }

  function next(length = total) {
    movedForwardRef.current = true;
    setFlipped(false);
    // Updater must stay pure — side effects (analytics, completion, progress)
    // are handled in the effects below, which dedupe via `completed`.
    setIndex((i) => (i < length - 1 ? i + 1 : 0));
  }

  // Deck completion: moving forward past the last card after every card was
  // shown. Going back from the first card to the last does not count.
  useEffect(() => {
    const prev = prevIndexRef.current;
    prevIndexRef.current = index;
    visitedRef.current.add(index);

    if (
      movedForwardRef.current && prev === total - 1 && index === 0 && !completed && total > 0
      && visitedRef.current.size >= total
    ) {
      setCompleted(true);
      if (sessionId) {
        saveFlashcardAttempt({
          sessionId,
          timestamp: new Date().toISOString(),
          reviewed: flashcards.length,
        });
      }
      onReviewComplete?.(flashcards.length);
    }
  }, [index, total, completed, sessionId, onReviewComplete, flashcards.length]);

  const uniqueTotal = flashcards.length;
  const progress = uniqueTotal ? Math.round((Math.min(revealed.size, uniqueTotal) / uniqueTotal) * 100) : 0;

  // The flip turns the card edge-on (120ms), swaps the face, then turns it
  // back (180ms). A second click during the first half undoes it from where
  // it is; a click after that finishes the current flip and starts a new one.
  const flip = useRef<{ anim: AnimationPlaybackControls; firstHalf: boolean } | null>(null);
  const handleFlip = () => {
    const el = cardRef.current;
    if (!el) {
      setRevealed((set) => (set.has(cardIndex) ? set : new Set(set).add(cardIndex)));
      setFlipped((f) => !f);
      return;
    }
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
    setRevealed((set) => (set.has(cardIndex) ? set : new Set(set).add(cardIndex)));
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

  const handleNext = (length?: number) => { next(length); slideIn(12); };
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
          <span className="tabular-nums">{safeIndex + 1} de {total}</span>
          <span aria-live="polite" className="truncate px-2 font-normal">{returnNote}</span>
          <span className="tabular-nums">{progress}%</span>
        </div>
        <div className="mt-1.5 h-[3px] w-full overflow-hidden rounded-full bg-c-surface-2" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Progreso de flashcards">
          <div className="h-full origin-left rounded-full bg-c-blue transition-transform duration-200 ease-out-strong" style={{ transform: `scaleX(${progress / 100})` }} />
        </div>
      </div>

      {completed && (
        <div className="w-full max-w-xl mx-auto mt-4 rounded-card border border-c-teal-border bg-c-teal-soft p-4 text-center">
          <p className="text-[12px] font-semibold text-c-teal">¡Deck completo!</p>
          <p className="mt-1 text-[11px] text-c-teal opacity-80">{uniqueTotal} flashcards repasadas. Seguí repasando para reforzar la retención.</p>
        </div>
      )}

      {/* Card */}
      <div className="flex flex-1 items-center justify-center py-4 sm:py-8" style={{ perspective: "1000px" }}>
        <button
          ref={cardButtonRef}
          onClick={() => {
            // A swipe ends in a click; it already moved the deck.
            if (swipedRef.current) { swipedRef.current = false; return; }
            handleFlip();
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") { e.preventDefault(); handleNext(); }
            if (e.key === "ArrowLeft") { e.preventDefault(); handlePrev(); }
          }}
          onPointerDown={(e) => { swipeRef.current = { x: e.clientX, y: e.clientY }; }}
          onPointerUp={(e) => {
            const start = swipeRef.current;
            swipeRef.current = null;
            if (!start) return;
            const dx = e.clientX - start.x;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - start.y) * 1.5) {
              swipedRef.current = true;
              if (dx < 0) handleNext(); else handlePrev();
            }
          }}
          style={{ touchAction: "pan-y" }}
          data-no-press
          className="group relative w-full max-w-xl cursor-pointer"
          aria-label={flipped ? "Ver pregunta" : "Ver respuesta"}
        >
          <div
            ref={cardRef}
            className="relative min-h-[200px] w-full rounded-panel border border-c-border bg-c-surface-2 p-6 sm:min-h-[280px] sm:p-8 flex flex-col items-center justify-center transition-[border-color,box-shadow] duration-150 hover:border-c-blue-border hover:shadow-xs"
            style={{ transformStyle: "preserve-3d" }}
          >
            <p className="mb-4 text-[9px] font-semibold uppercase tracking-widest text-c-muted">{flipped ? "RESPUESTA" : "PREGUNTA"}</p>
            <div className="text-[15px] font-medium text-c-text text-center leading-relaxed">
              <Md compact>{flipped ? card.answer : card.question}</Md>
            </div>
            {!flipped && <p className="mt-6 text-[10px] text-c-muted">Tocá la tarjeta para darla vuelta · deslizá para pasar</p>}
          </div>
        </button>
      </div>

      {/* Confidence rating — show only when flipped */}
      {flipped && onConfidence && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2" role="group" aria-label="¿Qué tan bien la sabías?">
          {CONFIDENCE_BUTTONS.map((btn) => (
            <button
              key={btn.value}
              onClick={() => {
                onConfidence(cardIndex, btn.value);
                if (sessionId && card) {
                  saveItemAttempt({
                    sessionId,
                    itemId: card.id || itemId("card", card.question),
                    kind: "card",
                    correct: btn.value !== "again",
                    at: new Date().toISOString(),
                  });
                }
                handleNext(requeue(btn.value));
                // Keep the keyboard on the deck: focus the next card.
                cardButtonRef.current?.focus();
              }}
              className={`min-h-11 rounded-btn border px-3 py-1.5 text-[12px] transition sm:min-h-0 sm:text-[11px] ${btn.color}`}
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
            setDeck(flashcards.map((_, i) => i));
            setReturnNote("");
            setCompleted(false);
            setRevealed(new Set());
            visitedRef.current = new Set([0]);
            movedForwardRef.current = false;
            prevIndexRef.current = 0;
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-btn border border-c-border text-[11px] text-c-muted hover:bg-c-surface-2"
          aria-label="Reiniciar"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reiniciar
        </button>
        <button
          onClick={() => handleNext()}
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
