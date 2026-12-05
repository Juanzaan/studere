"use client";

import { useMemo, useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import { classWeek, moveClass } from "@/lib/materias";
import type { Materia } from "@/lib/materia-types";
import type { StudySession } from "@/lib/types";
import { DialogActions, DialogShell, fieldClass, labelClass, primaryButton, secondaryButton } from "@/components/materias/dialog-shell";

/**
 * "Mover a…" on a class: pick the materia, the week and the topics by hand.
 * A week or topics the student picks from the lists are marked `"user"`, so
 * the AI never moves them again. Parts left untouched keep the class's own
 * placement in the same materia, or go back to `"ai"` in another one (the
 * week then follows the class date, also once a programme is loaded).
 */
export function MoveClassMenu({ session, materias }: { session: StudySession; materias: Materia[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Mover ${session.title} a…`}
        className="tap inline-flex h-8 shrink-0 items-center gap-1.5 rounded-btn border border-c-border px-2.5 text-[11px] font-medium text-c-muted transition-colors hover:bg-c-surface-2 hover:text-c-text focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring"
      >
        <ArrowRightLeft className="h-3 w-3" aria-hidden="true" />
        <span className="hidden sm:inline">Mover a…</span>
      </button>
      {open && <MoveClassDialog session={session} materias={materias} onClose={() => setOpen(false)} />}
    </>
  );
}

function MoveClassDialog({ session, materias, onClose }: { session: StudySession; materias: Materia[]; onClose: () => void }) {
  const [materiaId, setMateriaId] = useState(session.materiaId ?? "");
  const target = materias.find((m) => m.id === materiaId) ?? null;
  const [weekId, setWeekId] = useState(() => (target ? classWeek(target, session)?.id ?? "" : ""));
  const [topicIds, setTopicIds] = useState<string[]>(session.topicIds ?? []);
  const [weekTouched, setWeekTouched] = useState(false);
  const [topicsTouched, setTopicsTouched] = useState(false);

  const weeks = useMemo(() => [...(target?.weeks ?? [])].sort((a, b) => a.index - b.index), [target]);
  // Topics of the chosen week first, then the rest of the programme.
  const topics = useMemo(() => {
    const all = [...(target?.topics ?? [])].sort((a, b) => a.order - b.order);
    const inWeek = new Set(weeks.find((w) => w.id === weekId)?.topicIds ?? []);
    return [...all.filter((t) => inWeek.has(t.id)), ...all.filter((t) => !inWeek.has(t.id))];
  }, [target, weeks, weekId]);

  function changeMateria(id: string) {
    setMateriaId(id);
    setWeekId("");
    setTopicIds([]);
    setWeekTouched(false);
    setTopicsTouched(false);
  }

  function save() {
    const known = new Set(target?.topics.map((t) => t.id) ?? []);
    const sameMateria = materiaId === (session.materiaId ?? "");
    // Only a week chosen from a list the student could see is theirs.
    const weekChosen = weekTouched && weeks.length > 0;
    const topicsChosen = topicsTouched && topics.length > 0;
    moveClass(session.id, {
      materiaId,
      weekId: weekChosen ? weekId || undefined : sameMateria ? session.weekId : undefined,
      topicIds: (topicsChosen ? topicIds : sameMateria ? session.topicIds ?? [] : []).filter((id) => known.has(id)),
      weekPlacement: weekChosen ? "user" : sameMateria ? session.weekPlacement ?? "ai" : "ai",
      topicsPlacement: topicsChosen ? "user" : sameMateria ? session.topicsPlacement ?? "ai" : "ai",
    });
    onClose();
  }

  return (
    <DialogShell
      title={`Mover ${session.title}`}
      description="Lo que elijas a mano queda así: la IA no vuelve a mover esta clase."
      onClose={onClose}
    >
      <div className="space-y-3">
        <label className="block">
          <span className={labelClass}>Materia</span>
          <select value={materiaId} onChange={(e) => changeMateria(e.target.value)} className={fieldClass}>
            <option value="">Sin materia</option>
            {materias.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </label>
        {target && (
          <label className="block">
            <span className={labelClass}>Semana</span>
            <select
              value={weekId}
              onChange={(e) => {
                setWeekId(e.target.value);
                setWeekTouched(true);
              }}
              className={fieldClass}
              disabled={weeks.length === 0}
            >
              <option value="">Fuera de programa</option>
              {weeks.map((w) => (
                <option key={w.id} value={w.id}>{weekTitle(w.index, w.label)}</option>
              ))}
            </select>
          </label>
        )}
        {target && topics.length > 0 && (
          <fieldset>
            <legend className={labelClass}>Temas que se vieron</legend>
            <div className="max-h-[240px] space-y-0.5 overflow-y-auto rounded-input border border-c-border p-1">
              {topics.map((t) => (
                <label key={t.id} className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-btn px-2 text-[13px] text-c-text hover:bg-c-surface-2 lg:min-h-8 lg:text-[12px]">
                  <input
                    type="checkbox"
                    checked={topicIds.includes(t.id)}
                    onChange={(e) => {
                      setTopicsTouched(true);
                      setTopicIds((ids) => (e.target.checked ? [...ids, t.id] : ids.filter((id) => id !== t.id)));
                    }}
                    className="h-4 w-4 accent-[var(--c-blue)]"
                  />
                  {t.title}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </div>
      <DialogActions>
        <button type="button" onClick={onClose} className={secondaryButton}>Cancelar</button>
        <button type="button" onClick={save} className={primaryButton}>Guardar</button>
      </DialogActions>
    </DialogShell>
  );
}

/** "Semana 3" or "Semana 3 · Unidad 2: Dinámica" when the week has its own name. */
export function weekTitle(index: number, label: string): string {
  const base = `Semana ${index}`;
  return label && label.trim() !== base ? `${base} · ${label.trim()}` : base;
}
