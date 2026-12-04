"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sessionToken } from "@/lib/session-token";
import { useUser, useAuth } from "@clerk/nextjs";
import { ArrowUp, Copy, GripVertical, Loader2, Minus, X } from "lucide-react";
import { IconStude } from "@/components/brand/icons";
import { friendlyError } from "@/lib/friendly-error";
import { SEEK_EVENT } from "@/lib/transcript-excerpt";
import { BRAIN_PROMPT_TEMPLATES, buildBrainReply, createChatMessage } from "@/lib/session-utils";
import { sendStudeChat } from "@/lib/api";
import { getSessions } from "@/lib/storage";
import { ChatMessage, StudySession } from "@/lib/types";
import { useToastContext } from "@/components/toast-provider";

import Md from "@/components/lazy-md";
import { buildTranscriptExcerpt, linkMinuteCitations } from "@/lib/transcript-excerpt";

/**
 * Props for the StudeChatPopup component.
 */
type StudeChatPopupProps = {
  /** The current study session providing context for AI responses */
  session: StudySession;
  /** Message history to display */
  chatHistory: ChatMessage[];
  /** Called when the message history is updated (new message sent/received) */
  onChatUpdate: (messages: ChatMessage[]) => void;
  /** Called to close/dismiss the popup */
  onClose: () => void;
  /** Called when the user's message triggers a chart/render request */
  onChartDetected?: (chartData: { type: string; description: string; reply: string }) => void;
  /** If set, auto-sends this message on mount (for context-triggered chats) */
  initialMessage?: string;
};

const MIN_W = 360;
const MIN_H = 400;
const MAX_W = 800;
const MAX_H = 900;
const DEFAULT_W = 480;
const DEFAULT_H = 600;

const CHART_KEYWORDS = [
  "gráfico", "grafico", "chart", "graph", "diagrama", "mapa conceptual",
  "mind map", "pie chart", "bar chart", "line chart", "visualiza",
  "dibuja", "esquema", "tabla comparativa",
];

/**
 * Check if a user message requests a chart/graph visualization.
 * Returns 'bar', 'line', 'pie', 'mindmap', or null based on keyword matching.
 */
function detectChartRequest(message: string): string | null {
  const lower = message.toLowerCase();
  for (const kw of CHART_KEYWORDS) {
    if (lower.includes(kw)) {
      if (lower.includes("pie") || lower.includes("torta") || lower.includes("circular")) return "pie";
      if (lower.includes("bar") || lower.includes("barra")) return "bar";
      if (lower.includes("line") || lower.includes("línea") || lower.includes("linea") || lower.includes("tendencia")) return "line";
      if (lower.includes("mapa") || lower.includes("mind map") || lower.includes("conceptual") || lower.includes("diagrama") || lower.includes("esquema")) return "mindmap";
      return "bar";
    }
  }
  return null;
}

/**
 * Draggable, resizable AI chat popup for the Stude assistant.
 *
 * Features:
 * - Context-aware AI chat using session data (title, summary, concepts, transcript)
 * - Quick prompts from BRAIN_PROMPT_TEMPLATES
 * - Chart detection: requests for graphs trigger onChartDetected
 * - Focus trap + Escape to close + return focus on unmount
 * - Fallback to local heuristic replies (buildBrainReply) when server is unreachable
 * - Drag by title bar, resize by bottom-right handle
 *
 * @param {StudeChatPopupProps} props
 */
export function StudeChatPopup({ session, chatHistory, onChatUpdate, onClose, onChartDetected, initialMessage }: StudeChatPopupProps) {
  const toast = useToastContext();
  const { user } = useUser();
  const { getToken } = useAuth();
  const [input, setInput] = useState("");
  const [minimized, setMinimized] = useState(false);
  const [thinking, setThinking] = useState(false);
  const thinkingRef = useRef(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Dragging
  const [pos, setPos] = useState({ x: 40, y: 100 });
  useEffect(() => {
    setPos({ x: Math.max(40, window.innerWidth - DEFAULT_W - 40), y: 100 });
  }, []);
  const [size, setSize] = useState({ w: DEFAULT_W, h: DEFAULT_H });
  // The window it has to fit in: a phone or 200% zoom is smaller than the default chat.
  const [viewport, setViewport] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const measure = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const resizeRef = useRef<{ startX: number; startY: number; origW: number; origH: number } | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory.length]);

  // Focus trap y Escape key
  useEffect(() => {
    // Guardar foco anterior
    previousFocusRef.current = document.activeElement as HTMLElement;
    
    // Start where the user will type. Runs once: re-running on every parent
    // render pulled focus out of the text box after each answer.
    (inputRef.current ?? popupRef.current)?.focus();

    // Handler para Escape key
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
      
      // Focus trap
      if (e.key === 'Tab' && popupRef.current) {
        const focusableElements = popupRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (e.shiftKey && document.activeElement === firstElement) {
          e.preventDefault();
          lastElement?.focus();
        } else if (!e.shiftKey && document.activeElement === lastElement) {
          e.preventDefault();
          firstElement?.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      // Retornar foco al elemento anterior
      previousFocusRef.current?.focus();
    };
  }, []);

  // Auto-send the initial message on mount, and ALSO when a NEW
  // initialMessage arrives while the popup is already open (e.g. the user
  // clicks "Preguntar a Stude" a second time) — the old code tracked only
  // first mount and silently dropped later pre-filled messages.
  const lastInitialRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!initialMessage) return;
    if (lastInitialRef.current === initialMessage) return;
    lastInitialRef.current = initialMessage;
    sendMessage(initialMessage);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMessage]);

  // Drag handlers
  const onDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX: pos.x, origY: pos.y };

    function onMove(ev: MouseEvent) {
      if (!dragRef.current) return;
      const dx = ev.clientX - dragRef.current.startX;
      const dy = ev.clientY - dragRef.current.startY;
      setPos({
        x: Math.max(0, Math.min(window.innerWidth - 100, dragRef.current.origX + dx)),
        y: Math.max(0, Math.min(window.innerHeight - 60, dragRef.current.origY + dy)),
      });
    }
    function onUp() {
      dragRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [pos]);

  // Resize handlers
  const onResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    resizeRef.current = { startX: e.clientX, startY: e.clientY, origW: size.w, origH: size.h };

    function onMove(ev: MouseEvent) {
      if (!resizeRef.current) return;
      const dw = ev.clientX - resizeRef.current.startX;
      const dh = ev.clientY - resizeRef.current.startY;
      setSize({
        w: Math.min(MAX_W, Math.max(MIN_W, resizeRef.current.origW + dw)),
        h: Math.min(MAX_H, Math.max(MIN_H, resizeRef.current.origH + dh)),
      });
    }
    function onUp() {
      resizeRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [size]);

  // Set on every mount, not only at creation: Strict Mode (and React's
  // effect replays) unmount and remount, and a flag left false would keep
  // "Stude está pensando" on screen after the answer arrived.
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Local mirror of the conversation. Reading the `chatHistory` prop
  // directly in sendMessage is racy: two rapid sends would both start
  // from the stale prop and overwrite each other's updates. The ref is
  // updated synchronously, so replies are always appended to the latest
  // list and no user message is lost.
  const chatRef = useRef(chatHistory);
  useEffect(() => {
    chatRef.current = chatHistory;
  }, [chatHistory]);
  const msgSeqRef = useRef(0);

  async function sendMessage(message: string) {
    // Re-entrancy guard: quick-prompt buttons and handleSubmit share this
    // path, so concurrent AI requests (and the early spinner drop when the
    // first of several requests resolves) are prevented here.
    if (thinkingRef.current) return;
    thinkingRef.current = true;
    setThinking(true);

    const seq = msgSeqRef.current++;
    const userMsg = createChatMessage(`user-${Date.now()}-${seq}`, "user", message);
    const withUser = [...chatRef.current, userMsg];
    chatRef.current = withUser;
    onChatUpdate(withUser);

    let reply: string;
    let usedFallback = false;
    try {
      const token = await sessionToken(getToken);
      reply = await sendStudeChat({
        message,
        userId: user?.id,
        sessionContext: {
          title: session.title,
          course: session.course,
          summary: session.summary,
          concepts: session.keyConcepts,
          transcriptSnippet: buildTranscriptExcerpt(session, message),
          transcriptTimed: session.transcriptTimed === true,
        },
        chatHistory: withUser.slice(-16).map((m) => ({ role: m.role, content: m.content })),
      }, token || undefined);
    } catch (error) {
      toast.warning("Stude no pudo usar la IA", `${friendlyError(error)} Te respondo con lo que hay en tus apuntes.`);
      // Fallback to local heuristics
      const allSessions = getSessions();
      reply = buildBrainReply(session, message, allSessions);
      usedFallback = true;
    }

    // Always persist the reply — the parent (session detail) stays mounted
    // even if this popup unmounts, and losing the answer would strand the
    // user's message. Only UI state is guarded by the mounted check.
    const assistantMsg = createChatMessage(`assistant-${Date.now()}-${seq}`, "assistant", reply);
    chatRef.current = [...chatRef.current, assistantMsg];
    onChatUpdate(chatRef.current);

    thinkingRef.current = false;
    if (!isMountedRef.current) return;
    setThinking(false);

    // Check if this is a chart request
    const chartType = detectChartRequest(message);
    if (chartType && onChartDetected) {
      onChartDetected({ type: chartType, description: message, reply });
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || thinking) return;
    sendMessage(input.trim());
    setInput("");
  }

  // On a phone the chat takes the whole screen; elsewhere it stays inside the window.
  const compact = viewport !== null && viewport.w < 640;
  // Tapping a minute on a phone: fold the chat so the highlighted block shows.
  useEffect(() => {
    if (!compact) return;
    const onSeek = () => setMinimized(true);
    window.addEventListener(SEEK_EVENT, onSeek);
    return () => window.removeEventListener(SEEK_EVENT, onSeek);
  }, [compact]);
  const placement = (() => {
    if (!viewport) return { left: pos.x, top: pos.y, width: size.w, height: size.h };
    if (compact) return { left: 0, top: 0, width: viewport.w, height: viewport.h };
    const width = Math.min(size.w, viewport.w - 16);
    const height = Math.min(size.h, viewport.h - 16);
    return {
      left: Math.min(Math.max(8, pos.x), viewport.w - width - 8),
      top: Math.min(Math.max(8, pos.y), viewport.h - height - 8),
      width,
      height,
    };
  })();

  return (
    <div
      ref={popupRef}
      role="dialog"
      aria-modal="true"
      aria-label="Chat con Stude IA"
      tabIndex={-1}
      className={`animate-popup-in fixed z-50 flex flex-col overflow-hidden bg-c-surface ${compact ? "" : "rounded-panel border border-c-border shadow-card"}`}
      style={{
        ...placement,
        height: minimized ? 52 : placement.height,
        transition: minimized ? "height 200ms cubic-bezier(0.23, 1, 0.32, 1)" : undefined,
      }}
    >
      {/* Title bar — draggable */}
      <div
        onMouseDown={onDragStart}
        className="flex h-[52px] shrink-0 cursor-move items-center gap-2 border-b border-c-border bg-c-surface px-3"
      >
        <div className="flex items-center justify-center rounded-pill border border-c-blue-border bg-c-blue-soft px-2 py-0.5">
          <IconStude className="h-3 w-3 text-c-blue" />
        </div>
        <span className="flex-1 text-[12px] font-semibold text-c-text">Stude</span>
        <button
          onClick={() => setMinimized((v) => !v)}
          className="flex h-7 w-7 items-center justify-center rounded-btn text-c-muted transition hover:bg-c-surface-2 hover:text-c-text"
          aria-label="Minimizar"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={onClose}
          className="flex h-7 w-7 items-center justify-center rounded-btn text-c-muted transition hover:bg-c-red-soft hover:text-c-red"
          aria-label="Cerrar"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {!minimized && (
        <>
          {/* Messages */}
          <div className="flex-1 space-y-2 overflow-y-auto p-3" aria-live="polite" aria-atomic="false" aria-relevant="additions">
            {chatHistory.map((msg) => (
              <div
                key={msg.id}
                className={`group/msg relative px-3.5 py-2.5 text-[12px] ${
                  msg.role === "assistant"
                    ? "rounded-card border border-c-border bg-c-surface-2 text-c-text [&_h1]:text-[13px] [&_h1]:font-semibold [&_h1]:mt-2 [&_h1]:mb-1 [&_h2]:text-[12px] [&_h2]:font-semibold [&_h2]:mt-2 [&_h2]:mb-1 [&_h3]:text-[11px] [&_h3]:font-semibold [&_h3]:mt-1.5 [&_h3]:mb-0.5 [&_p]:text-[12px] [&_p]:leading-relaxed [&_p]:mb-1.5 [&_ul]:text-[12px] [&_ul]:pl-4 [&_ul]:mb-1.5 [&_ol]:text-[12px] [&_ol]:pl-4 [&_ol]:mb-1.5 [&_li]:mb-0.5 [&_strong]:font-semibold [&_code]:text-[11px] [&_code]:bg-c-surface [&_code]:px-1 [&_code]:rounded-sm [&_blockquote]:border-l-2 [&_blockquote]:border-c-blue [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-c-muted"
                    : "ml-8 whitespace-pre-wrap rounded-card border border-c-blue-border bg-c-blue-soft text-c-text"
                }`}
              >
                {msg.role === "assistant" ? (
                  <div className="prose-sm max-w-none">
                    <Md compact>{linkMinuteCitations(msg.content, session)}</Md>
                  </div>
                ) : (
                  <p className="text-[12px] text-c-text">{msg.content}</p>
                )}
                {msg.role === "assistant" && (
                  <button
                    onClick={() => navigator.clipboard?.writeText(msg.content)}
                    className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-btn border border-c-border bg-c-surface text-c-muted opacity-0 transition hover:text-c-text focus-visible:opacity-100 group-hover/msg:opacity-100 [@media(hover:none)]:opacity-100"
                    aria-label="Copiar"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
            {thinking && (                <div className="flex items-center gap-2 rounded-card border border-c-border bg-c-surface-2 px-3.5 py-2.5" role="status">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-c-blue" aria-hidden="true" />
                  <span className="text-[11px] text-c-muted">Stude está pensando…</span>
                </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Quick prompts */}
          <div className="flex flex-wrap gap-1.5 border-t border-c-border px-3 py-2">
            {BRAIN_PROMPT_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                onClick={() => sendMessage(tpl.prompt)}
                className="rounded-btn border border-c-border bg-c-surface px-2.5 py-1 text-[11px] text-c-muted transition hover:border-c-blue-border hover:bg-c-surface-2 hover:text-c-text"
              >
                {tpl.label}
              </button>
            ))}
          </div>

          {/* Input */}
          <form onSubmit={handleSubmit} className="flex items-end gap-2 border-t border-c-border p-3">
            <label htmlFor="stude-chat-input" className="sr-only">Mensaje para Stude</label>
            <textarea
              ref={inputRef}
              id="stude-chat-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit(e);
                }
              }}
              rows={2}
              placeholder="Preguntale a Stude..."
              className="flex-1 resize-none rounded-input border border-c-border bg-c-surface-2 px-3 py-2 text-[16px] leading-5 sm:text-[12px] text-c-text outline-hidden placeholder:text-c-muted focus:border-c-blue-border"
            />
            <button
              type="submit"
              disabled={thinking || !input.trim()}
              aria-label="Enviar mensaje"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-btn bg-c-blue text-c-on-blue transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </form>

          {/* Resize handle */}
          {!compact && <div
            onMouseDown={onResizeStart}
            className="absolute bottom-0 right-0 flex h-5 w-5 cursor-se-resize items-center justify-center text-c-border"
          >
            <GripVertical className="h-3 w-3 -rotate-45" />
          </div>}
        </>
      )}
    </div>
  );
}
