"use client";

import { useRouter } from "next/navigation";
import { sessionToken } from "@/lib/session-token";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { IconStude } from "@/components/brand/icons";
import { flashcardsToCsv, sessionToMarkdown, triggerDownload } from "@/lib/exporters";
import { generateFlashcards } from "@/lib/study-generator";
import { deleteSession, patchSession, restoreSession } from "@/lib/storage";
import { createBookmarkFromSegment, createComment, createInsights } from "@/lib/session-utils";
import { evaluateExercise } from "@/lib/api";
import { ActionItem, ChatMessage, StudySession } from "@/lib/types";
import { useThrottledPersist } from "@/lib/use-throttled-persist";
import { enter, prefersReducedMotion } from "@/src/shared/hooks/useAnimations";
import { stagger } from "motion";
import { FLASHCARD_INTERVALS, QUIZ_ACCURACY_THRESHOLDS } from "@/lib/constants";
import { compressImage } from "@/lib/image-compression";
import { useFocus } from "@/lib/focus-context";
import { SessionHeader, ConceptsSidebar, FocusPanelSwitcher, FocusPanel, TasksPanel } from "@/src/domains/sessions/components";
import { PomodoroTimer } from "@/components/pomodoro-timer";
import { materiaChip } from "@/lib/materias";
import { useMaterias } from "@/src/shared/hooks/useMaterias";

import { useToastContext } from "@/components/toast-provider";
import { PanelErrorBoundary } from "@/components/error-boundary";
import { SEEK_EVENT, type SeekDetail } from "@/lib/transcript-excerpt";
import { SummaryPanel, InsightsPanel, NotesPanel } from "@/components/session-panels";
import {
  FlashcardViewer,
  QuizViewer,
  MindMapCanvas,
  StudeChatPopup,
  StudeChartWindow,
  completionRate,
} from "@/components/session-detail-helpers";

/** Screen-reader labels for each focus panel (stable reference — do not recreate per render). */
const PANEL_LABELS: Record<FocusPanel, string> = {
  summary: "Resumen IA",
  flashcards: "Flashcards",
  quiz: "Quiz",
  mindmap: "Mapa Mental",
  tasks: "Tareas",
  insights: "Insights",
  notes: "Mis Notas",
};

/**
 * Main session detail view — the core study workspace.
 *
 * Manages a two-column layout (concepts sidebar + content panels) with:
 * - 7 focus panels: Summary, Flashcards, Quiz, Mind Map, Tasks, Insights, Notes
 * - Animated panel transitions via Motion
 * - Pomodoro timer integration (focus mode)
 * - Exercise submission with AI evaluation (text + image)
 * - Flashcard spaced repetition (confidence-based intervals)
 * - Bookmarking, commenting, and flashcard generation from transcript segments
 * - Aria-live region for screen reader panel announcements
 * - Resizable concepts sidebar with drag handle
 *
 * @param {Object} props
 * @param {StudySession} props.session - The complete study session data to render
 */
export function SessionDetail({ session }: { session: StudySession }) {
  const router = useRouter();
  const toast = useToastContext();
  const { getToken } = useAuth();
  const { isFocused, enterFocus, exitFocus } = useFocus();
  const [current, setCurrent] = useState(session);
  const throttledPersist = useThrottledPersist(session.id, 500);

  // Cross-tab / cross-navigation sync: if the parent hands us a DIFFERENT
  // session object (edited/deleted in another tab → shell reload), adopt it.
  // The lastWriteRef guard prevents our own throttled writes (which trigger
  // SESSIONS_UPDATED_EVENT → shell reload → new object with identical
  // content) from clobbering newer local edits.
  const lastPropsRef = useRef(session);
  const lastWriteRef = useRef(0);
  useEffect(() => {
    if (session !== lastPropsRef.current) {
      lastPropsRef.current = session;
      if (Date.now() - lastWriteRef.current > 600) {
        setCurrent(session);
      }
    }
  }, [session]);
  // "Física I · Semana 4" chip; the materias also change when the class moves.
  const materias = useMaterias();
  const { materiaId, weekId, classDate, weekPlacement } = current;
  const chip = useMemo(
    () => (materias === null ? null : materiaChip({ materiaId, weekId, classDate, weekPlacement })),
    [materias, materiaId, weekId, classDate, weekPlacement],
  );
  const [conceptsOpen, setConceptsOpen] = useState(true);
  const [resizing, setResizing] = useState(false);
  const revealedFresh = useRef(false);
  const [focusPanel, setFocusPanel] = useState<FocusPanel>("summary");
  // A minute chip in a Stude answer was clicked: show it in the transcript.
  const [seekTo, setSeekTo] = useState<{ seconds: number; nonce: number } | null>(null);
  useEffect(() => {
    const onSeek = (event: Event) => {
      const { seconds } = (event as CustomEvent<SeekDetail>).detail;
      setFocusPanel("summary");
      setSeekTo({ seconds, nonce: Date.now() });
    };
    window.addEventListener(SEEK_EVENT, onSeek);
    return () => window.removeEventListener(SEEK_EVENT, onSeek);
  }, []);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [pendingChatMessage, setPendingChatMessage] = useState<string | undefined>(undefined);
  const [chartData, setChartData] = useState<{ type: string; description: string; reply: string } | null>(null);
  const [exerciseInput, setExerciseInput] = useState<Record<string, string>>({});
  const [evaluatingTask, setEvaluatingTask] = useState<string | null>(null);
  const [conceptsWidth, setConceptsWidth] = useState(240);
  const isDragging = useRef(false);
  const panelContainerRef = useRef<HTMLDivElement>(null);
  const liveRegionRef = useRef<HTMLDivElement>(null);

  const startX = useRef(0);
  const startWidth = useRef(240);

  useEffect(() => {
    if (!confirmDelete) return;
    const timer = setTimeout(() => setConfirmDelete(false), 5000);
    return () => clearTimeout(timer);
  }, [confirmDelete]);

  // ── Panel transition animation ────────────────────────────────────────
  useLayoutEffect(() => {
    if (prefersReducedMotion() || !panelContainerRef.current) return;
    const children = Array.from(panelContainerRef.current.children);
    if (!children.length) return;

    // Switching panels happens many times per session: the new panel fades in
    // as one block, no movement, no stagger. The one exception is the first
    // look at a pack that was just generated, revealed once, section by
    // section, with gaps that shrink so it reads as one wave.
    const fresh = !revealedFresh.current && Date.now() - new Date(session.createdAt).getTime() < 2 * 60_000;
    revealedFresh.current = true;
    const run = fresh
      ? enter(children, { opacity: 0, y: 12 }, { duration: 0.3, delay: stagger(0.08, { ease: "easeOut" }) })
      : enter(children, { opacity: 0 }, { duration: 0.15 });
    return () => run?.complete();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPanel]);

  // ── Focus management + scroll reset + a11y announcement ───────────────
  const isFirstPanelRef = useRef(true);
  useEffect(() => {
    // Reset scroll to the top. Instant: a smooth scroll would be a second movement on top of the fade.
    panelContainerRef.current?.scrollTo({ top: 0 });

    // Anunciar panel activo via aria-live
    if (liveRegionRef.current) {
      liveRegionRef.current.textContent = `Panel activo: ${PANEL_LABELS[focusPanel]}`;
    }

    // Mover foco al contenedor del panel, pero no al abrir la sesión: ahí el
    // foco queda donde el navegador lo pone y no se pinta un anillo sin motivo.
    if (isFirstPanelRef.current) {
      isFirstPanelRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      panelContainerRef.current?.focus({ preventScroll: true });
    }, 50);

    return () => clearTimeout(timer);
  }, [focusPanel, PANEL_LABELS]);

  const filteredConcepts = current.keyConcepts;

  /**
   * Optimistic update — updates UI immediately, persists to storage via throttled write.
   * Does NOT recompute derived fields (completionRate, insights).
   */
  function persist(nextSession: StudySession) {
    lastWriteRef.current = Date.now();
    setCurrent(nextSession); // UI update inmediato (optimistic)
    throttledPersist(nextSession); // throttled write
  }

  /**
   * Optimistic update with derived field recalculation.
   * Recomputes completionRate and insights before persisting.
   * Use for state changes that affect study metrics.
   */
  function persistWithDerived(nextSession: StudySession) {
    const withDerived: StudySession = {
      ...nextSession,
      studyMetrics: {
        ...nextSession.studyMetrics,
        completionRate: completionRate(nextSession),
      },
    };
    withDerived.insights = createInsights(withDerived);
    persist(withDerived);
  }

  /** Toggle the session's starred/favorite status. */
  function toggleStarred() {
    persist({ ...current, starred: !current.starred });
  }

  /** Delete the session and navigate back to dashboard. */
  function handleDelete() {
    const removed = deleteSession(current.id);
    router.push("/dashboard");
    if (removed) {
      toast.success("Sesión eliminada", removed.title, 8000, {
        label: "Deshacer",
        onClick: () => {
          if (restoreSession(removed)) router.push(`/sessions/${removed.id}`);
          else toast.error("No pudimos recuperarla", "El almacenamiento del navegador está lleno.");
        },
      });
    }
  }

  /** Export the session content as a Markdown file download. */
  function exportMd() {
    triggerDownload(current.id + ".md", sessionToMarkdown(current), "text/markdown;charset=utf-8");
  }

  /** Export flashcards as a CSV file download. */
  function exportCsv() {
    triggerDownload(current.id + "-flashcards.csv", flashcardsToCsv(current), "text/csv;charset=utf-8");
  }

  /** Toggle an action item between pending and completed. */
  function toggleTask(id: string) {
    persistWithDerived({
      ...current,
      actionItems: current.actionItems.map((item) =>
        item.id === id ? { ...item, status: item.status === "completed" ? "pending" : "completed" } : item
      ),
    });
  }

  /**
   * Submit an exercise to AI for evaluation.
   * Shows optimistic submission state, handles success/failure feedback via toast.
   * @param taskId - Action item ID to evaluate
   * @param answerType - 'text' for written answers, 'image' for photo upload
   * @param content - The answer content (text string or base64 data URL for images)
   */
  async function submitExercise(taskId: string, answerType: "text" | "image", content: string) {
    setEvaluatingTask(taskId);
    const task = current.actionItems.find((t) => t.id === taskId);
    if (!task) { setEvaluatingTask(null); return; }

    const submission = { type: answerType, content, submittedAt: new Date().toISOString() } as const;
    // Optimistic: save submission immediately
    const withSubmission = {
      ...current,
      actionItems: current.actionItems.map((item) =>
        item.id === taskId ? { ...item, submission } : item
      ),
    };
    persist(withSubmission);

    try {
      const token = await sessionToken(getToken);
      const feedback = await evaluateExercise({
        exercise: task.exercisePrompt || task.title,
        studentAnswer: content,
        answerType,
        context: `Materia: ${current.course}. Sesión: ${current.title}. Conceptos: ${current.keyConcepts.map((c) => c.term).join(", ")}`,
      }, token || undefined);
      persistWithDerived({
        ...withSubmission,
        actionItems: withSubmission.actionItems.map((item) =>
          item.id === taskId ? { ...item, submission, feedback, status: feedback.grade === "correct" ? "completed" : item.status } : item
        ),
      });
      if (feedback.grade === "correct") {
        toast.success("¡Excelente!", "Tu respuesta es correcta.");
      } else if (feedback.grade === "incorrect") {
        toast.warning("Respuesta incorrecta", "Revisá el feedback de Stude.");
      } else {
        toast.info("Respuesta parcial", "Revisá el feedback para mejorar.");
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Error desconocido";
      toast.error("Error al evaluar ejercicio", errorMessage);
      persistWithDerived({
        ...withSubmission,
        actionItems: withSubmission.actionItems.map((item) =>
          item.id === taskId
            ? { ...item, submission, feedback: { grade: "partial" as const, explanation: `Error al evaluar: ${errorMessage}. Intentá de nuevo más tarde.`, receivedAt: new Date().toISOString() } }
            : item
        ),
      });
    } finally {
      setEvaluatingTask(null);
    }
  }

  /**
   * Handle image file upload for exercise evaluation.
   * Compresses the image before submission, falls back to original if compression fails.
   */
  async function handleImageUpload(taskId: string, file: File) {
    try {
      const compressedDataUrl = await compressImage(file, 1200, 1200, 0.8);
      submitExercise(taskId, "image", compressedDataUrl);
    } catch (error) {
      toast.warning("Compresión fallida", "Usando imagen original.");
      // Fallback: usar imagen original si compresión falla
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        submitExercise(taskId, "image", dataUrl);
      };
      reader.onerror = () => {
        toast.error("Error al cargar imagen", "No se pudo procesar el archivo.");
      };
      reader.readAsDataURL(file);
    }
  }

  /** Toggle a bookmark on a transcript segment. */
  function toggleBookmark(segmentId: string, label: string) {
    const exists = current.bookmarks.some((bookmark) => bookmark.segmentId === segmentId);
    persist({
      ...current,
      bookmarks: exists
        ? current.bookmarks.filter((bookmark) => bookmark.segmentId !== segmentId)
        : [...current.bookmarks, createBookmarkFromSegment(current.id, segmentId, label)],
    });
  }

  /** Add a comment to the session, optionally anchored to a specific transcript segment. */
  function addComment(text: string, segmentId?: string) {
    persist({
      ...current,
      comments: [createComment(current.id, text, segmentId), ...current.comments],
    });
  }

  /** Create a flashcard from a transcript segment's text content. */
  function addFlashcardFromSegment(text: string) {
    // Embed a short excerpt in the question so every segment produces a
    // UNIQUE card — otherwise all cards share "¿Qué explica este fragmento?"
    // and the normalizer's dedupe (>70% overlap) silently drops all but one.
    const excerpt = text.trim().split(/\s+/).slice(0, 6).join(" ") || "este fragmento";
    persist({
      ...current,
      flashcards: [
        ...current.flashcards,
        {
          question: `¿Qué explica "…${excerpt}…"?`,
          answer: text,
        },
      ],
    });
    setFocusPanel("flashcards");
  }

  /** Generate additional flashcards from existing concepts and transcript sentences. */
  function handleGenerateMoreFlashcards() {
    const existingQuestions = new Set(current.flashcards.map((f) => f.question));
    const sentences = current.transcript.map((s) => s.text);
    const newCards = generateFlashcards(
      current.keyConcepts,
      sentences,
      existingQuestions,
      current.flashcards.length,
    );
    if (newCards.length === 0) return;
    persist({
      ...current,
      flashcards: [...current.flashcards, ...newCards],
    });
  }

  /**
   * Record confidence rating for a flashcard, updating its spaced repetition interval.
   * Uses FLASHCARD_INTERVALS constants to compute next review date.
   */
  function handleFlashcardConfidence(cardIndex: number, confidence: import("@/lib/types").Flashcard["confidence"]) {
    const now = new Date();
    const interval = FLASHCARD_INTERVALS[confidence || "good"] || FLASHCARD_INTERVALS.good;
    const nextReview = new Date(now.getTime() + interval * 86400000).toISOString();
    persist({
      ...current,
      flashcards: current.flashcards.map((card, i) =>
        i === cardIndex ? { ...card, confidence, lastReviewed: now.toISOString(), nextReview, interval } : card
      ),
    });
  }

  /** Persist updated chat history from Stude chat popup (keeps the last 100 messages). */
  function handleChatUpdate(messages: ChatMessage[]) {
    persist({ ...current, chatHistory: messages.slice(-100) });
  }

  /** Open the Stude chat popup with a pre-filled message from a transcript segment or insight. */
  function handleOpenChatWith(message: string) {
    setPendingChatMessage(message);
    setShowChat(true);
  }

  /**
   * Record quiz completion result and update study metrics.
   * Computes accuracy percentage and increments review count.
   */
  function handleQuizComplete(correct: number, total: number) {
    persistWithDerived({
      ...current,
      studyMetrics: {
        ...current.studyMetrics,
        quizAccuracy: Math.round((correct / total) * 100),
        reviewCount: current.studyMetrics.reviewCount + 1,
        lastReviewedAt: new Date().toISOString(),
      },
    });
  }

  /** Record a flashcard review session and auto-complete the first pending action item. */
  function handleFlashcardReview(reviewed: number) {
    let completedFirst = false;
    persistWithDerived({
      ...current,
      studyMetrics: {
        ...current.studyMetrics,
        reviewCount: current.studyMetrics.reviewCount + 1,
        lastReviewedAt: new Date().toISOString(),
      },
      actionItems: current.actionItems.map((item) => {
        // Complete the FIRST pending item (the old code hardcoded index 1,
        // which marked the second item instead).
        if (!completedFirst && item.status === "pending") {
          completedFirst = true;
          return { ...item, status: "completed" };
        }
        return item;
      }),
    });
  }

  /**
   * Start drag-to-resize for the concepts sidebar.
   * Clamps width between 160px and 400px.
   * Sets `col-resize` cursor globally during drag.
   */
  function handleMouseDown(e: React.MouseEvent) {
    isDragging.current = true;
    setResizing(true);
    startX.current = e.clientX;
    startWidth.current = conceptsWidth;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging.current) return;
      const delta = e.clientX - startX.current;
      const newWidth = Math.min(Math.max(startWidth.current + delta, 160), 400);
      setConceptsWidth(newWidth);
    };

    const handleMouseUp = () => {
      isDragging.current = false;
      setResizing(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col md:h-full">
      {/* Pomodoro timer — only in focus mode */}
      {isFocused && (
        <div className="shrink-0">
          <PomodoroTimer onExit={exitFocus} />
        </div>
      )}

      {/* Session Header — only in normal mode */}
      {!isFocused && (
        <div className="mb-4 shrink-0">
          <SessionHeader
            session={current}
            starred={current.starred}
            confirmDelete={confirmDelete}
            onToggleStarred={toggleStarred}
            onExportMd={exportMd}
            onExportCsv={exportCsv}
            onDeleteClick={() => setConfirmDelete(true)}
            onDeleteConfirm={handleDelete}
            onDeleteCancel={() => setConfirmDelete(false)}
            onFocusMode={enterFocus}
            materiaChip={chip}
          />
        </div>
      )}

      {/* Two-column layout */}
      {/* Below md the concepts column is hidden: the panel needs the full width. */}
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* LEFT: Concepts sidebar */}
        {!isFocused && (
          <div
            className={`hidden shrink-0 overflow-y-auto md:block ${resizing ? "" : "transition-[width] duration-200 ease-out-strong"}`}
            style={{ width: conceptsOpen ? conceptsWidth : 44 }}
          >
            <ConceptsSidebar
              concepts={filteredConcepts}
              isOpen={conceptsOpen}
              searchQuery=""
              onToggle={() => setConceptsOpen(!conceptsOpen)}
            />
          </div>
        )}

        {/* DIVIDER: Drag handle — only when sidebar is open */}
        {!isFocused && conceptsOpen && (
          <div
            onMouseDown={handleMouseDown}
            className="hidden w-4 shrink-0 cursor-col-resize items-center justify-center transition-colors hover:bg-c-blue-soft active:bg-c-blue-soft md:flex"
            title="Arrastra para redimensionar"
          >
            <div className="h-8 w-0.5 rounded-full bg-c-border" />
          </div>
        )}

        {/* RIGHT: Tab bar + Content panels */}
        <div className={`min-h-0 flex-1 overflow-y-auto rounded-panel border border-c-border bg-c-surface ${!isFocused && !conceptsOpen ? "md:ml-4" : ""}`}>

          {/* Tab bar — sticky inside this scroll container */}
          <div className="sticky top-0 z-20 flex min-h-12 items-center border-b border-c-border bg-c-surface px-4 py-2">
            <FocusPanelSwitcher
              activePanel={focusPanel}
              onPanelChange={setFocusPanel}
            />
          </div>

          {/* Panel content with transition */}
          <div
            ref={panelContainerRef}
            key={focusPanel}
            role="region"
            aria-label={PANEL_LABELS[focusPanel]}
            tabIndex={-1}
            // pb-16 leaves room to scroll the last line out from under the fixed Stude button.
            className="p-4 pb-16 outline-hidden"
          >
            {focusPanel === "summary" && (
              <PanelErrorBoundary panelName="Resumen">
                <SummaryPanel
                  session={current}
                  onToggleBookmark={toggleBookmark}
                  onAddComment={addComment}
                  onAddFlashcard={addFlashcardFromSegment}
                  onOpenChat={handleOpenChatWith}
                  seekTo={seekTo}
                />
              </PanelErrorBoundary>
            )}

            {focusPanel === "flashcards" && (
              <FlashcardViewer
                flashcards={current.flashcards}
                sessionId={current.id}
                onReviewComplete={handleFlashcardReview}
                onGenerateMore={handleGenerateMoreFlashcards}
                onConfidence={handleFlashcardConfidence}
              />
            )}

            {focusPanel === "quiz" && (
              <QuizViewer
                quiz={current.quiz}
                sessionId={current.id}
                onQuizComplete={handleQuizComplete}
              />
            )}

            {focusPanel === "mindmap" && (
              <MindMapCanvas mindMap={current.mindMap} keyConcepts={current.keyConcepts} />
            )}

            {focusPanel === "tasks" && (
              <PanelErrorBoundary panelName="Tareas">
                <TasksPanel
                  tasks={current.actionItems}
                  exerciseInput={exerciseInput}
                  evaluatingTaskId={evaluatingTask}
                  onToggleTask={toggleTask}
                  onExerciseInputChange={(taskId: string, value: string) =>
                    setExerciseInput({ ...exerciseInput, [taskId]: value })}
                  onSubmitExercise={(taskId: string) => {
                    const text = exerciseInput[taskId]?.trim();
                    if (text) {
                      submitExercise(taskId, "text", text);
                      setExerciseInput({ ...exerciseInput, [taskId]: "" });
                    }
                  }}
                  onCaptureImage={(taskId: string) => {
                    const input = document.createElement("input");
                    input.type = "file";
                    input.accept = "image/*";
                    input.onchange = (e) => {
                      const file = (e.target as HTMLInputElement).files?.[0];
                      if (file) handleImageUpload(taskId, file);
                    };
                    input.click();
                  }}
                />
              </PanelErrorBoundary>
            )}

            {focusPanel === "insights" && (
              <PanelErrorBoundary panelName="Conceptos">
                <InsightsPanel session={current} />
              </PanelErrorBoundary>
            )}

            {focusPanel === "notes" && (
              <PanelErrorBoundary panelName="Notas">
                <NotesPanel session={current} onAddComment={addComment} />
              </PanelErrorBoundary>
            )}
          </div>

          {/* Visually hidden aria-live region for screen readers */}
          <div
            ref={liveRegionRef}
            aria-live="polite"
            aria-atomic="true"
            className="sr-only"
          />
        </div>
      </div>

      {/* Floating Stude button */}
      {!showChat && (
        <button
          onClick={() => setShowChat(true)}
          className="fixed bottom-[28px] right-[28px] z-40 flex h-8 items-center gap-[6px] rounded-btn border border-c-blue-border bg-c-blue-soft px-3 text-[11px] font-medium text-c-blue transition hover:opacity-90"
        >
          <IconStude className="h-4 w-4" />
          Stude
        </button>
      )}

      {/* Stude Chat popup — keep existing implementation */}
      {showChat && (
        <PanelErrorBoundary panelName="Chat">
          <StudeChatPopup
            session={current}
            chatHistory={current.chatHistory}
            onChatUpdate={handleChatUpdate}
            initialMessage={pendingChatMessage}
            onClose={() => { setShowChat(false); setPendingChatMessage(undefined); }}
            onChartDetected={(data) => setChartData(data)}
          />
        </PanelErrorBoundary>
      )}

      {/* Stude chart window */}
      {chartData && (
        <StudeChartWindow
          session={current}
          chartData={chartData as { type: "bar" | "line" | "pie" | "mindmap"; description: string; reply: string }}
          onClose={() => setChartData(null)}
          onElementClick={(label) => {
            setShowChat(true);
          }}
        />
      )}
    </div>
  );
}
