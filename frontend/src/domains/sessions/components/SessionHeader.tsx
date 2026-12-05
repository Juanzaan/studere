"use client";

import { Star, Timer, Download, Trash2 } from "lucide-react";
import { StudySession } from "@/lib/types";
import { sessionDurationLabel } from "@/lib/session-utils";

interface SessionHeaderProps {
  session: StudySession;
  starred: boolean;
  confirmDelete: boolean;
  onToggleStarred: () => void;
  onExportMd: () => void;
  onExportCsv: () => void;
  onDeleteClick: () => void;
  onDeleteConfirm: () => void;
  onDeleteCancel: () => void;
  onFocusMode?: () => void;
}

export function SessionHeader({
  session,
  starred,
  confirmDelete,
  onToggleStarred,
  onExportMd,
  onExportCsv,
  onDeleteClick,
  onDeleteConfirm,
  onDeleteCancel,
  onFocusMode,
}: SessionHeaderProps) {
  return (
    <div className="rounded-panel border border-c-border bg-c-surface p-4 overflow-hidden">
      {/* Badges row */}
      <div className="mb-2 flex items-center gap-2">
        <button
          onClick={onToggleStarred}
          aria-pressed={starred}
          className={`tap flex items-center justify-center gap-1 rounded-pill px-2.5 py-0.5 text-[11px] font-medium transition focus-visible:outline-hidden ${
            starred
              ? "bg-c-amber-soft text-c-amber"
              : "bg-c-surface-2 text-c-muted hover:text-c-amber"
          }`}
        >
          <Star className={`h-3 w-3 ${starred ? "fill-current" : ""}`} />
          {starred ? "Destacada" : "Destacar"}
        </button>
      </div>

      {/* Title */}
      <h1 className="font-serif text-[24px] font-medium leading-tight text-c-text">
        {session.title}
      </h1>

      {/* Meta */}
      <p className="mt-1 text-[12px] text-c-muted">
        {session.course ? session.course + " · " : ""}
        {[session.sourceFileName, sessionDurationLabel(session), `${session.stats.wordCount} palabras`].filter(Boolean).join(" · ")}
      </p>

      {/* Action buttons */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {onFocusMode && (
          <button
            onClick={onFocusMode}
            className="tap flex items-center justify-center gap-1.5 rounded-btn border border-c-blue-border bg-c-blue-soft px-3 py-1.5 text-[12px] text-c-blue transition hover:opacity-80 focus-visible:outline-hidden"
          >
            <Timer className="h-3 w-3" aria-hidden="true" />
            Modo foco
          </button>
        )}
        <button
          onClick={onExportMd}
          className="tap flex items-center justify-center gap-1.5 rounded-btn border border-c-border px-3 py-1.5 text-[12px] text-c-muted transition hover:bg-c-surface-2 focus-visible:outline-hidden"
        >
          <Download className="h-3.5 w-3.5" />
          Markdown
        </button>
        <button
          onClick={onExportCsv}
          className="tap flex items-center justify-center gap-1.5 rounded-btn border border-c-border px-3 py-1.5 text-[12px] text-c-muted transition hover:bg-c-surface-2 focus-visible:outline-hidden"
        >
          <Download className="h-3.5 w-3.5" />
          CSV
        </button>
        {!confirmDelete ? (
          <button
            onClick={onDeleteClick}
            className="tap ml-auto flex items-center justify-center gap-1.5 rounded-btn border border-transparent px-3 py-1.5 text-[12px] text-c-red transition hover:border-c-red-border hover:bg-c-red-soft focus-visible:outline-hidden"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Eliminar
          </button>
        ) : (
          <div
            className="ml-auto flex items-center gap-2"
            role="group"
            aria-label="¿Eliminar esta sesión?"
            onKeyDown={(e) => {
              if (e.key === "Escape") { e.stopPropagation(); onDeleteCancel(); }
            }}
          >
            <span className="text-[12px] text-c-muted">¿Eliminar?</span>
            <button
              onClick={onDeleteConfirm}
              className="tap flex items-center justify-center gap-1.5 rounded-btn bg-c-red px-3 py-1.5 text-[12px] font-medium text-c-surface transition hover:opacity-90"
            >
              Sí, eliminar
            </button>
            <button
              // The safe choice gets the focus, so Enter does not delete.
              autoFocus
              onClick={onDeleteCancel}
              className="tap flex items-center justify-center rounded-btn border border-c-border px-3 py-1.5 text-[12px] text-c-muted transition hover:bg-c-surface-2 focus-visible:outline-hidden"
            >
              Cancelar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
