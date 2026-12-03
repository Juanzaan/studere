"use client";

import { memo, useCallback, useRef } from "react";
import Link from "next/link";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { Star } from "lucide-react";
import { StudySession } from "@/lib/types";
import { useFadeInStagger } from "@/src/shared/hooks/useAnimations";
import { IllustrationScene } from "@/components/illustration-scene";

gsap.registerPlugin(useGSAP);

/**
 * Reusable session records table with empty state, star toggle, and
 * responsive column visibility.
 *
 * Desktop: full table with Sesión, Duración, Fecha, Creador, Fav columns.
 * Mobile: compact view showing session + inline meta · date on a single row.
 * Empty state: renders {@link IllustrationScene} with contextual title/description.
 * Star button: GSAP scale-bounce animation on click.
 *
 * Memoized with React.memo for performance (used in Dashboard, Library, Starred).
 */

const AVATAR_COLORS = [
  "border-c-blue-border bg-c-blue-soft text-c-blue",
  "border-c-teal-border bg-c-teal-soft text-c-teal",
  "border-c-violet-border bg-c-violet-soft text-c-violet",
] as const;

/** Extract the first 2 characters of a session title for avatar display. */
function getInitials(title: string): string {
  return title.trim().slice(0, 2).toUpperCase();
}

/** Props for the SessionRecordsTable component. */
type SessionRecordsTableProps = {
  /** Sessions to display; `null` while storage has not been read yet (renders placeholder rows). */
  sessions: StudySession[] | null;
  /** Title shown when the list is empty */
  emptyTitle: string;
  /** Description shown when the list is empty */
  emptyDescription: string;
  /** Optional button shown under the empty state */
  emptyAction?: { label: string; onClick: () => void };
  /** Called when the star button is clicked for a session */
  onToggleStar?: (sessionId: string) => void;
};

export const SessionRecordsTable = memo(function SessionRecordsTable({ sessions, emptyTitle, emptyDescription, emptyAction, onToggleStar }: SessionRecordsTableProps) {
  const tableRef = useRef<HTMLDivElement>(null);

  useFadeInStagger(tableRef, '[data-session-row]', { y: 10, stagger: 0.05, duration: 0.4 });

  if (sessions && sessions.length === 0) {
    return (
      <div className="rounded-panel border border-dashed border-c-border bg-c-surface px-8 py-10 text-center">
        {/* TODO: Replace placeholder-empty with Blush SVG when available.
            Keep data-layer-name convention for animation support. */}
        <div className="mx-auto w-40">
          <IllustrationScene
            src="placeholder-empty"
            animation={{
              delay: 0.1,
              floatLayers: ["dots"],
            }}
          />
        </div>
        <h2 className="mt-2 font-serif text-[18px] font-medium text-c-text">{emptyTitle}</h2>
        <p className="mx-auto mt-1 max-w-md text-[12px] leading-relaxed text-c-muted">{emptyDescription}</p>
        {emptyAction && (
          <button
            onClick={emptyAction.onClick}
            className="mt-4 rounded-btn border border-c-border px-3 py-1.5 text-[12px] font-medium text-c-text transition-colors hover:bg-c-surface-2"
          >
            {emptyAction.label}
          </button>
        )}
      </div>
    );
  }

  return (
    <div ref={tableRef} className="overflow-hidden rounded-panel border border-c-border bg-c-surface">
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr className="border-b border-c-border bg-c-surface-2">
            <th scope="col" className="px-4 py-2.5 text-left text-[10px] font-medium uppercase tracking-wide text-c-muted">
              Sesión
            </th>
            <th scope="col" className="hidden w-24 px-4 py-2.5 text-left text-[10px] font-medium uppercase tracking-wide text-c-muted md:table-cell">
              Duración
            </th>
            <th scope="col" className="hidden w-28 px-4 py-2.5 text-left text-[10px] font-medium uppercase tracking-wide text-c-muted md:table-cell">
              Fecha
            </th>
            <th scope="col" className="hidden w-24 px-4 py-2.5 text-left text-[10px] font-medium uppercase tracking-wide text-c-muted md:table-cell">
              Creador
            </th>
            <th scope="col" className="w-16 px-4 py-2.5 text-right text-[10px] font-medium uppercase tracking-wide text-c-muted">
              Fav
            </th>
          </tr>
        </thead>
        <tbody>
          {sessions === null && <PlaceholderRows />}
          {(sessions ?? []).map((session, index) => {
            const avatarColor = AVATAR_COLORS[index % 3];
            return (
              <tr
                key={session.id}
                data-session-row
                className="group border-b border-c-border transition-colors last:border-b-0 hover:bg-c-surface-2"
              >
                <td className="px-4 py-3.5 md:py-3">
                  <Link
                    href={`/sessions/${session.id}`}
                    className="flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-c-blue focus-visible:ring-inset rounded-btn"
                  >
                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-btn border text-[11px] font-semibold ${avatarColor} md:h-8 md:w-8`}>
                      {getInitials(session.title)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-medium text-c-text" title={session.title}>{session.title}</p>
                      <p className="truncate text-[10px] text-c-muted" title={session.course || undefined}>{session.course || "Sin materia"}</p>
                      {/* Mobile-only compact meta: duration · date */}
                      <p className="mt-0.5 truncate text-[10px] text-c-muted md:hidden">
                        {session.stats.estimatedDurationMinutes} min · {new Date(session.createdAt).toLocaleDateString("es-AR", { day: "numeric", month: "short" })}
                      </p>
                    </div>
                  </Link>
                </td>
                <td className="hidden px-4 py-3.5 align-middle text-[11px] text-c-muted md:table-cell md:py-3">
                  {session.stats.estimatedDurationMinutes} min
                </td>
                <td className="hidden px-4 py-3.5 align-middle text-[11px] text-c-muted md:table-cell md:py-3">
                  {new Date(session.createdAt).toLocaleDateString("es-AR")}
                </td>
                <td className="hidden px-4 py-3.5 align-middle text-[11px] text-c-muted md:table-cell md:py-3">
                  Tú
                </td>
                <td className="px-4 py-3.5 align-middle text-right md:py-3">
                  <button
                    onClick={(e) => {
                      const btn = e.currentTarget.querySelector(".star-icon");
                      if (btn && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                        gsap.fromTo(btn, { scale: 1 }, { scale: 1.15, duration: 0.1, ease: "power1.out", yoyo: true, repeat: 1 });
                      }
                      onToggleStar?.(session.id);
                    }}
                    className="ml-auto flex h-10 w-10 items-center justify-center rounded-btn transition-transform duration-150 ease-out-strong active:scale-[0.97] md:h-8 md:w-8"
                    aria-label={session.starred ? "Quitar de destacados" : "Destacar sesión"}
                  >
                    <Star className={`star-icon h-[14px] w-[14px] transition-colors ${session.starred ? "fill-current text-c-amber" : "text-c-muted opacity-30 group-hover:opacity-60"}`} />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
});

/**
 * Rows shown before storage is read. Same cells, padding and line heights as a
 * real row, with the text replaced by bars, so the list does not change height
 * when the sessions arrive.
 */
function PlaceholderRows() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <tr key={i} aria-hidden="true" className="border-b border-c-border last:border-b-0">
          <td className="px-4 py-3.5 md:py-3">
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 shrink-0 rounded-btn bg-c-surface-2" />
              <div className="min-w-0 flex-1">
                <p className="text-[12px]"><span className="inline-block h-[0.8em] w-2/3 rounded bg-c-surface-2 align-middle" /></p>
                <p className="text-[10px]"><span className="inline-block h-[0.8em] w-1/3 rounded bg-c-surface-2 align-middle" /></p>
                <p className="mt-0.5 text-[10px] md:hidden"><span className="inline-block h-[0.8em] w-1/4 rounded bg-c-surface-2 align-middle" /></p>
              </div>
            </div>
          </td>
          <td className="hidden px-4 py-3.5 md:table-cell md:py-3" />
          <td className="hidden px-4 py-3.5 md:table-cell md:py-3" />
          <td className="hidden px-4 py-3.5 md:table-cell md:py-3" />
          <td className="px-4 py-3.5 md:py-3"><div className="ml-auto h-10 w-10 md:h-8 md:w-8" /></td>
        </tr>
      ))}
    </>
  );
}
