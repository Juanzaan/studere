"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, RotateCcw, Trophy, XCircle } from "lucide-react";
import { QuizItem } from "@/lib/types";
import { itemId } from "@/lib/item-ids";
import { saveItemAttempt, saveQuizAttempt } from "@/lib/analytics-storage";

import Md from "@/components/lazy-md";

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

/** Question order and, per question, the order its options are shown in. */
type Layout = { questions: number[]; options: number[][] };

function naturalLayout(quiz: QuizItem[]): Layout {
  return {
    questions: quiz.map((_, i) => i),
    options: quiz.map((q) => (q.options || []).map((_, i) => i)),
  };
}

function shuffled<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A new order for a retry, so the answer is not "the B again". */
function shuffledLayout(quiz: QuizItem[]): Layout {
  return {
    questions: shuffled(quiz.map((_, i) => i)),
    options: quiz.map((q) => shuffled((q.options || []).map((_, i) => i))),
  };
}

/**
 * Props for the QuizViewer component.
 */
type QuizViewerProps = {
  /** Array of quiz questions with options and explanations */
  quiz: QuizItem[];
  /** Session ID for saving attempt analytics */
  sessionId: string;
  /** Called when all questions have been answered */
  onQuizComplete?: (correct: number, total: number) => void;
};

/**
 * Interactive quiz viewer with A/B/C/D multiple choice, instant feedback,
 * and scoring. Supports both option-based quizzes and a legacy fallback
 * (shows explanation as text when no options are provided).
 *
 * Renders a progress bar (`role="progressbar"`), a score summary with
 * contextual message on completion, and per-question explanations
 * revealed after answering.
 *
 * @param {QuizViewerProps} props
 */
export function QuizViewer({ quiz, sessionId, onQuizComplete }: QuizViewerProps) {
  // answers[i] = index of chosen option, or undefined if unanswered
  const [answers, setAnswers] = useState<Map<number, number>>(new Map());
  const [trackedCompletion, setTrackedCompletion] = useState(false);
  // The first attempt shows the material as written; each retry reshuffles.
  const [layout, setLayout] = useState<Layout>(() => naturalLayout(quiz));
  const questionRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const summaryRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (layout.questions.length !== quiz.length) setLayout(naturalLayout(quiz));
  }, [quiz, layout.questions.length]);

  const totalAnswered = answers.size;
  const correctCount = [...answers.entries()].filter(
    ([qi, chosen]) => chosen === quiz[qi]?.correct
  ).length;
  const allDone = totalAnswered === quiz.length && quiz.length > 0;
  const pct = allDone ? Math.round((correctCount / quiz.length) * 100) : 0;

  useEffect(() => {
    if (allDone && !trackedCompletion) {
      saveQuizAttempt({
        sessionId,
        timestamp: new Date().toISOString(),
        correct: correctCount,
        total: quiz.length,
      });
      onQuizComplete?.(correctCount, quiz.length);
      setTrackedCompletion(true);
    }
  }, [allDone, correctCount, onQuizComplete, quiz.length, sessionId, trackedCompletion]);

  if (quiz.length === 0) {
    return (
      <div className="rounded-panel border border-dashed border-c-border bg-c-surface p-8 text-center text-[12px] text-c-muted">
        No hay preguntas para esta sesión.
      </div>
    );
  }

  function choose(questionIndex: number, optionIndex: number) {
    if (answers.has(questionIndex)) return; // already answered
    const next = new Map(answers).set(questionIndex, optionIndex);
    const item = quiz[questionIndex];
    if (item) {
      saveItemAttempt({
        sessionId,
        itemId: item.id || itemId("quiz", item.question),
        kind: "quiz",
        correct: optionIndex === item.correct,
        at: new Date().toISOString(),
      });
    }
    setAnswers(next);
    // Keep the keyboard moving: the next unanswered question, or the result.
    requestAnimationFrame(() => {
      const upcoming = layout.questions.find((qi) => !next.has(qi));
      if (upcoming === undefined) {
        summaryRef.current?.focus({ preventScroll: true });
        summaryRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        return;
      }
      const card = questionRefs.current.get(upcoming);
      card?.querySelector<HTMLButtonElement>("button:not([disabled])")?.focus({ preventScroll: true });
      card?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  }

  function reset() {
    setAnswers(new Map());
    setTrackedCompletion(false);
    setLayout(shuffledLayout(quiz));
    requestAnimationFrame(() => summaryRef.current?.scrollIntoView({ block: "nearest" }));
  }

  // Check if quiz has new-format options or is legacy (no options)
  const hasOptions = quiz[0]?.options && quiz[0].options.length >= 2;

  return (
    <div className="space-y-4">
      {/* ── Progress bar ── */}
      <div>
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-medium text-c-muted">
            {totalAnswered} / {quiz.length} respondidas
            {totalAnswered > 0 && <span className="ml-2 text-c-teal">{correctCount} correctas</span>}
          </p>
          {totalAnswered > 0 && (
            <button onClick={reset} className="flex items-center gap-1.5 text-[11px] text-c-muted transition hover:text-c-text">
              <RotateCcw className="h-3 w-3" /> Reiniciar y mezclar
            </button>
          )}
        </div>
        <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-c-surface-2" role="progressbar" aria-valuenow={totalAnswered} aria-valuemin={0} aria-valuemax={quiz.length} aria-label={allDone ? `Quiz completado: ${correctCount} de ${quiz.length} correctas` : `${totalAnswered} de ${quiz.length} respondidas`}>
          <div
            className="h-full w-full origin-left rounded-full bg-c-blue transition-transform duration-200 ease-out-strong"
            style={{ transform: `scaleX(${totalAnswered / quiz.length})` }}
          />
        </div>
      </div>

      {/* ── Score summary when done ── */}
      <div ref={summaryRef} tabIndex={-1} aria-live="polite" className="outline-hidden">
      {allDone && (
        <div className={`animate-fade-in-up flex items-center gap-3 rounded-panel border p-4 ${pct >= 70 ? "border-c-teal-border bg-c-teal-soft" : pct >= 40 ? "border-c-amber-border bg-c-amber-soft" : "border-c-red-border bg-c-red-soft"}`}>
          <Trophy className={`h-5 w-5 ${pct >= 70 ? "text-c-teal" : pct >= 40 ? "text-c-amber" : "text-c-red"}`} />
          <div>
            <p className="text-[13px] font-semibold text-c-text"><span className="text-c-blue">{pct}%</span> — {correctCount} de {quiz.length} correctas</p>
            <p className="text-[11px] text-c-muted">
              {pct >= 90 ? "¡Excelente! Dominás el tema." : pct >= 70 ? "¡Muy bien! Repasá los errores." : pct >= 40 ? "Bien, pero hay conceptos para repasar." : "Necesitás repasar este tema antes del examen."}
            </p>
          </div>
        </div>
      )}
      </div>

      {/* ── Questions ── */}
      {layout.questions.map((qi, position) => {
        const item = quiz[qi];
        if (!item) return null;
        const chosen = answers.get(qi);
        const answered = chosen !== undefined;
        const isCorrect = answered && chosen === item.correct;

        return (
          <div
            key={qi}
            ref={(el) => {
              if (el) questionRefs.current.set(qi, el);
              else questionRefs.current.delete(qi);
            }}
            className="rounded-panel border border-c-border bg-c-surface p-4"
          >
            <p className="text-[13px] font-medium leading-relaxed text-c-text">
              {position + 1}. {item.question}
            </p>

            {hasOptions && item.options && item.options.length >= 2 ? (
              /* ── Multiple choice options ── */
              <div className="mt-3 space-y-2">
                {(layout.options[qi]?.length === item.options.length ? layout.options[qi] : item.options.map((_, i) => i)).map((oi, shownAt) => {
                  const opt = item.options[oi];
                  const isChosen = chosen === oi;
                  const isCorrectOption = oi === item.correct;
                  let optClass = "border-c-border bg-c-surface-2 hover:border-c-blue-border hover:text-c-text cursor-pointer";

                  if (answered) {
                    if (isCorrectOption) {
                      optClass = "border-c-teal bg-c-teal-soft text-c-text";
                    } else if (isChosen && !isCorrectOption) {
                      optClass = "border-c-red bg-c-red-soft text-c-text";
                    } else {
                      optClass = "border-c-border bg-c-surface text-c-muted";
                    }
                  }

                  return (
                    <button
                      key={oi}
                      onClick={() => choose(qi, oi)}
                      disabled={answered}
                      className={`flex w-full items-center gap-3 rounded-card border p-3 text-left text-[12px] transition-[color,background-color,border-color,opacity] duration-200 ease-out-strong ${optClass}`}
                    >
                      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-btn text-[11px] font-bold transition-colors duration-200 ease-out-strong ${
                        answered && isCorrectOption
                          ? "bg-c-teal text-c-surface"
                          : answered && isChosen && !isCorrectOption
                          ? "bg-c-red text-c-surface"
                          : "border border-c-border bg-c-surface text-c-muted"
                      }`}>
                        {answered && isCorrectOption ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : answered && isChosen ? <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> : OPTION_LETTERS[shownAt]}
                      </span>
                      <span className="flex-1 text-[12px] text-c-text">{opt}</span>
                      {answered && isCorrectOption && <span className="shrink-0 text-[11px] font-medium text-c-teal">Correcta</span>}
                      {answered && isChosen && !isCorrectOption && <span className="shrink-0 text-[11px] font-medium text-c-red">Tu respuesta</span>}
                    </button>
                  );
                })}
              </div>
            ) : (
              /* ── Legacy fallback (no options) — show explanation as text ── */
              <div className="mt-3 text-[12px] text-c-muted">
                <Md compact>{item.explanation || ""}</Md>
              </div>
            )}

            {/* ── Explanation after answer ── */}
            {answered && item.explanation && (
              <div className="mt-3 rounded-card border border-c-border bg-c-surface-2 p-3">
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-c-muted">Explicación</p>
                <Md compact className="text-[13px] leading-relaxed text-c-text">{item.explanation}</Md>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
