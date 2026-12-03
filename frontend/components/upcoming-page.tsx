"use client";

import { useMemo, useRef } from "react";
import Link from "next/link";
import { ArrowRight, CircleDashed } from "lucide-react";
import { useFadeInStagger } from "@/src/shared/hooks/useAnimations";
import { useStoredSessions } from "@/src/shared/hooks/useStoredSessions";

/**
 * Upcoming page: what is still pending, pulled from the action items each
 * session already carries (the generator writes them; the user ticks them
 * off in the Tareas panel). Grouped by session, newest class first.
 *
 * Calendar sync is not built yet (issue #6), so the calendar card only
 * points to Integraciones.
 */
export function UpcomingPage() {
  const headerRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<HTMLDivElement>(null);
  const [stored] = useStoredSessions();
  const sessions = useMemo(() => stored ?? [], [stored]);

  useFadeInStagger(headerRef, ".upcoming-header", { y: 16, stagger: 0.06, duration: 0.5 });
  useFadeInStagger(itemsRef, ".upcoming-item", { y: 12, stagger: 0.08, duration: 0.4, delay: 0.15 });


  const groups = useMemo(
    () =>
      sessions
        .map((session) => ({
          session,
          pending: (session.actionItems ?? []).filter((item) => item.status !== "completed"),
        }))
        .filter((group) => group.pending.length > 0),
    [sessions],
  );
  const pendingCount = groups.reduce((sum, group) => sum + group.pending.length, 0);

  return (
    <div className="space-y-4">
      <div ref={headerRef}>
        <h1 className="upcoming-header font-serif text-[28px] font-medium leading-tight tracking-[-0.01em] text-c-text">
          Próximos
        </h1>
        <p className="upcoming-header mt-1 text-[12px] text-c-muted">
          {pendingCount > 0
            ? `${pendingCount} ${pendingCount === 1 ? "tarea pendiente" : "tareas pendientes"} de tus clases.`
            : "Las tareas que salen de cada clase aparecen acá hasta que las marques como hechas."}
        </p>
      </div>

      <div ref={itemsRef} className="space-y-3">
        {stored === null ? (
          // Before storage is read: a card the size of one group, not "Nada pendiente".
          <div aria-hidden="true" className="h-[150px] rounded-panel border border-c-border bg-c-surface" />
        ) : groups.length === 0 ? (
          <div className="upcoming-item rounded-panel border border-dashed border-c-border bg-c-surface p-6 text-center">
            <p className="font-serif text-[18px] font-medium text-c-text">Nada pendiente</p>
            <p className="mt-1 text-[12px] text-c-muted">Cuando generes una sesión, sus tareas de repaso aparecen acá.</p>
          </div>
        ) : (
          groups.map(({ session, pending }) => (
            <section key={session.id} className="upcoming-item rounded-panel border border-c-border bg-c-surface p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-c-muted">{session.course || "Sin materia"}</p>
                  <h2 className="mt-1 truncate text-[14px] font-semibold text-c-text">{session.title}</h2>
                </div>
                <Link
                  href={`/sessions/${session.id}`}
                  className="inline-flex shrink-0 items-center gap-1 text-[11px] text-c-muted transition-colors hover:text-c-text"
                >
                  Abrir clase
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
              <ul className="mt-3 space-y-2">
                {pending.map((item) => (
                  <li key={item.id} className="flex items-start gap-2.5 text-[12.5px] text-c-text">
                    <CircleDashed className="mt-[2px] h-3.5 w-3.5 shrink-0 text-c-muted" aria-hidden="true" />
                    <span className="min-w-0 flex-1">{item.title}</span>
                    {item.dueLabel && (
                      <span className="shrink-0 rounded-pill bg-c-surface-2 px-2 py-0.5 text-[10px] text-c-muted">{item.dueLabel}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      {/* After the list is known, so it never sits where the list is about to grow. */}
      {stored !== null && (
      <div className="rounded-panel border border-c-border bg-c-surface p-4">
        <h2 className="text-[13px] font-medium text-c-text">Calendario</h2>
        <p className="mt-1 text-[12px] leading-relaxed text-c-muted">
          Todavía no se sincroniza con Google Calendar ni Outlook. Podés ver el estado en Integraciones.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link
            href="/integrations"
            aria-label="Conectar Google Calendar"
            className="rounded-btn border border-c-border px-3 py-1.5 text-[12px] text-c-text transition-colors hover:bg-c-surface-2"
          >
            Google Calendar
          </Link>
          <Link
            href="/integrations"
            aria-label="Conectar Microsoft Outlook"
            className="rounded-btn border border-c-border px-3 py-1.5 text-[12px] text-c-text transition-colors hover:bg-c-surface-2"
          >
            Outlook
          </Link>
        </div>
      </div>
      )}
    </div>
  );
}
