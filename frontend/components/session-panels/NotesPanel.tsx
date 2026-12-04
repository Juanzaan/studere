"use client";

import { useEffect, useState } from "react";
import { StudySession } from "@/lib/types";
import { safeGetItem, safeSetItem } from "@/lib/local-storage-guard";

/**
 * Notes panel — free-form textarea for personal notes and saved comments/bookmarks.
 *
 * What is being typed is kept as a draft in this browser as you type, so a
 * reload or a closed tab does not lose it. "Guardar nota" (or leaving the
 * field) adds it to the session's saved notes.
 */

const draftKey = (sessionId: string) => `studere.note-draft.${sessionId}`;

interface NotesPanelProps {
  /** Current session data */
  session: StudySession;
  /** Save a comment/note */
  onAddComment: (text: string) => void;
}

/**
 * @param {NotesPanelProps} props
 */
export function NotesPanel({ session, onAddComment }: NotesPanelProps) {
  const [userNotes, setUserNotes] = useState(() =>
    typeof window === "undefined" ? "" : safeGetItem(draftKey(session.id)) ?? "",
  );

  // Keep the draft as it is typed (shortly after each pause).
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        if (userNotes) safeSetItem(draftKey(session.id), userNotes);
        else window.localStorage.removeItem(draftKey(session.id));
      } catch {
        // storage unavailable: the draft lives only in the field
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [userNotes, session.id]);

  function saveNote() {
    if (userNotes.trim()) {
      onAddComment(userNotes.trim());
      setUserNotes("");
    }
  }

  return (
    <div className="space-y-3">
      <textarea
        value={userNotes}
        onChange={(e) => setUserNotes(e.target.value)}
        onBlur={saveNote}
        aria-label="Tu nota"
        placeholder="Escribí tus notas acá. Se guardan solas mientras escribís."
        className="h-48 w-full resize-none rounded-input border border-c-border bg-c-surface-2 p-4 text-[12px] leading-relaxed text-c-text outline-hidden placeholder:text-c-muted focus:border-c-blue-border"
      />
      {userNotes.trim() && (
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-c-muted">Borrador guardado en este navegador.</p>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={saveNote}
            className="h-8 rounded-btn bg-c-blue px-3 text-[11px] font-medium text-c-on-blue transition hover:opacity-90"
          >
            Guardar nota
          </button>
        </div>
      )}
      {session.comments.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-medium text-c-muted">
            Notas guardadas
          </p>
          {session.comments.map((c) => (
            <div
              key={c.id}
              className="rounded-card border border-c-border bg-c-surface-2 p-2 text-[11px] text-c-muted"
            >
              {c.text}
            </div>
          ))}
        </div>
      )}
      {session.bookmarks.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-medium text-c-muted">
            Marcadores
          </p>
          {session.bookmarks.map((b) => (
            <div
              key={b.id}
              className="rounded-card border border-c-border bg-c-surface-2 p-2 text-[11px] text-c-muted"
            >
              {b.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
