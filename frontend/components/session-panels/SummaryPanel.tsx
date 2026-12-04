"use client";

import { matchesQuery } from "@/lib/search";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Bookmark,
  MessageSquarePlus,
  Search,
  FileText,
  FileAudio2,
  Film,
} from "lucide-react";
import { IconFlashcards, IconStude } from "@/components/brand/icons";
import { StudySession } from "@/lib/types";
import { segmentTime, timestampSeconds } from "@/lib/transcript-excerpt";
import { Highlight } from "@/src/shared/components/Highlight";

import Md from "@/components/lazy-md";
import { sessionDurationLabel } from "@/lib/session-utils";

/**
 * Summary panel — displays the AI-generated Markdown summary and the full
 * collapsible transcript with per-segment actions.
 *
 * Features:
 * - Renders summary via {@link Md} (Markdown + KaTeX + callouts)
 * - Collapsible transcript with search/filter
 * - Per-segment actions: copy, bookmark, comment, create flashcard, ask Stude
 * - Shows source file metadata (type, duration, word count)
 */

interface SummaryPanelProps {
  /** Current session data */
  session: StudySession;
  /** Toggle bookmark on a transcript segment */
  onToggleBookmark: (segmentId: string, label: string) => void;
  /** Add a comment, optionally anchored to a segment */
  onAddComment: (text: string, segmentId?: string) => void;
  /** Create a flashcard from a segment's text */
  onAddFlashcard: (text: string) => void;
  /** Open Stude chat with a pre-filled message about a segment */
  onOpenChat: (message: string) => void;
  /** A minute Stude cited; the transcript opens on the block that holds it. */
  seekTo?: { seconds: number; nonce: number } | null;
}

export function SummaryPanel({
  session,
  onToggleBookmark,
  onAddComment,
  onAddFlashcard,
  onOpenChat,
  seekTo,
}: SummaryPanelProps) {
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();

  const filteredTranscript = useMemo(() => {
    if (!q) return session.transcript;
    return session.transcript.filter((segment) => matchesQuery([segment.text], q));
  }, [session.transcript, q]);

  // Open the transcript on the block that holds a cited minute: the last
  // block that starts at or before it.
  const listRef = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<string | null>(null);
  useEffect(() => {
    if (!seekTo || !session.transcriptTimed) return;
    let found: string | null = null;
    for (const segment of session.transcript) {
      const start = timestampSeconds(segment.timestamp);
      if (start !== null && start <= seekTo.seconds) found = segment.id;
    }
    if (!found) return;
    setTranscriptOpen(true);
    setQuery("");
    setTarget(found);
  }, [seekTo, session.transcript, session.transcriptTimed]);
  useEffect(() => {
    if (!target || !transcriptOpen) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-segment="${target}"]`);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    el?.focus({ preventScroll: true });
    const timer = setTimeout(() => setTarget(null), 2400);
    return () => clearTimeout(timer);
  }, [target, transcriptOpen]);

  const sourceIcon =
    session.sourceKind === "video" ? Film : session.sourceKind === "audio" ? FileAudio2 : FileText;
  const SourceIcon = sourceIcon;

  return (
    <div className="space-y-4">
      {session.sourceFileName && session.sourceFileName !== "Sin archivo" && (
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-pill border border-c-blue-border bg-c-blue-soft px-3 py-1 text-[11px] font-medium text-c-blue">
            <FileText className="h-3 w-3" />
            {session.sourceFileName}
          </span>
          <span className="text-[11px] text-c-muted">
            {[sessionDurationLabel(session), `${session.stats.wordCount} palabras`].filter(Boolean).join(" · ")}
          </span>
        </div>
      )}
      <Md>{session.summary || "*Sin resumen generado todavía.*"}</Md>

      {/* ── Collapsible transcript ── */}
      <div className="mt-4 rounded-panel border border-c-border">
        <button
          onClick={() => setTranscriptOpen(!transcriptOpen)}
          className="flex w-full items-center justify-between px-4 py-3 text-[11px] font-semibold text-c-muted transition hover:text-c-text"
        >
          <span className="flex items-center gap-2">
            <SourceIcon className="h-3.5 w-3.5" />
            {session.sourceKind === "text" ? "Texto de la clase" : "Transcripción"} ({session.transcript.length} bloques)
          </span>
          {transcriptOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
        {transcriptOpen && (
          <div ref={listRef} className="space-y-2 border-t border-c-border p-3">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3 w-3 -translate-y-1/2 text-c-muted" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar en la transcripción..."
                className="h-8 w-full rounded-input border border-c-border bg-c-surface-2 pl-9 pr-3 text-[11px] text-c-muted outline-hidden placeholder:text-c-muted focus:border-c-blue-border"
              />
            </label>
            {filteredTranscript.map((segment) => {
              const bookmarked = session.bookmarks.some((b) => b.segmentId === segment.id);
              const time = segmentTime(session, segment);
              const isTarget = target === segment.id;
              return (
                <div
                  key={segment.id}
                  data-segment={segment.id}
                  tabIndex={isTarget ? -1 : undefined}
                  className={`group mb-2 border-l-2 pl-3 outline-hidden transition-colors duration-500 hover:border-c-blue ${
                    isTarget ? "border-c-blue bg-c-blue-soft" : "border-c-border"
                  }`}
                >
                  {time && (
                    <span className="font-mono text-[10px] font-semibold tabular-nums text-c-muted">{time}</span>
                  )}
                  <p className={`${time ? "mt-1 " : ""}text-[12px] leading-relaxed text-c-muted`}>
                    <Highlight text={segment.text} query={q} />
                  </p>
                  <div className="mt-1.5 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                    <button
                      onClick={() => navigator.clipboard?.writeText(segment.text)}
                      className="flex h-6 w-6 items-center justify-center rounded-btn border border-c-border text-c-muted hover:text-c-blue"
                      aria-label="Copiar texto al portapapeles"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => onToggleBookmark(segment.id, segment.text.slice(0, 42))}
                      className={`flex h-6 w-6 items-center justify-center rounded-btn border ${
                        bookmarked
                          ? "border-c-amber-border bg-c-amber-soft text-c-amber"
                          : "border-c-border text-c-muted hover:text-c-blue"
                      }`}
                      aria-label={bookmarked ? "Quitar marcador" : "Agregar marcador"}
                    >
                      <Bookmark className={`h-3 w-3 ${bookmarked ? "fill-current" : ""}`} />
                    </button>
                    <button
                      onClick={() => onAddComment(`Revisar: ${segment.text.slice(0, 90)}`, segment.id)}
                      className="flex h-6 w-6 items-center justify-center rounded-btn border border-c-border text-c-muted hover:text-c-blue"
                      aria-label="Agregar comentario"
                    >
                      <MessageSquarePlus className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => onAddFlashcard(segment.text)}
                      className="flex h-6 w-6 items-center justify-center rounded-btn border border-c-border text-c-muted hover:text-c-blue"
                      aria-label="Crear flashcard con este fragmento"
                    >
                      <IconFlashcards className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => onOpenChat(`Explicame este fragmento: ${segment.text}`)}
                      className="flex h-6 w-6 items-center justify-center rounded-btn border border-c-border text-c-muted hover:text-c-blue"
                      aria-label="Preguntar a Stude sobre este fragmento"
                    >
                      <IconStude className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
