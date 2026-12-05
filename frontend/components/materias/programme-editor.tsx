"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { shiftLocalDay } from "@/lib/local-date";
import { saveMateria } from "@/lib/materias";
import type { BibItem, Materia, Topic, Week } from "@/lib/materia-types";
import { fieldClass, labelClass, primaryButton, secondaryButton } from "@/components/materias/dialog-shell";

type DraftTopic = { id: string; title: string; source?: Topic };
type DraftWeek = { id: string; label: string; startDate: string; topics: DraftTopic[]; source?: Week };
type DraftBib = { id: string; raw: string; source?: BibItem };

let counter = 0;
function draftId(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function toDraft(materia: Materia): { weeks: DraftWeek[]; loose: DraftTopic[]; bib: DraftBib[] } {
  const byId = new Map(materia.topics.map((t) => [t.id, t]));
  const placed = new Set<string>();
  const weeks = [...materia.weeks]
    .sort((a, b) => a.index - b.index)
    .map((week) => ({
      id: week.id,
      label: week.label === `Semana ${week.index}` ? "" : week.label,
      startDate: week.startDate ?? "",
      source: week,
      topics: week.topicIds
        .map((id) => byId.get(id))
        .filter((t): t is Topic => !!t && !placed.has(t.id))
        .map((t) => {
          placed.add(t.id);
          return { id: t.id, title: t.title, source: t };
        }),
    }));
  const loose = [...materia.topics]
    .sort((a, b) => a.order - b.order)
    .filter((t) => !placed.has(t.id))
    .map((t) => ({ id: t.id, title: t.title, source: t }));
  const bib = materia.bibliography.map((b) => ({ id: b.id, raw: b.raw, source: b }));
  return { weeks, loose, bib };
}

/**
 * Build or edit a materia's programme by hand: weeks (optional name and start
 * day), the topics of each week, topics outside any week, and the
 * bibliography. Works on a draft; "Guardar programa" stores the materia
 * (a virtual materia is stored then) and calls `onDone`, or, with `onSave`,
 * hands the edited materia to it instead (the import review stores it after
 * asking). Empty topic and bibliography lines are dropped.
 */
export function ProgrammeEditor({
  materia,
  onDone,
  onSave,
}: {
  materia: Materia;
  onDone: () => void;
  onSave?: (next: Materia) => void;
}) {
  const initial = toDraft(materia);
  const [weeks, setWeeks] = useState<DraftWeek[]>(() =>
    initial.weeks.length > 0 || initial.loose.length > 0
      ? initial.weeks
      : [{ id: draftId("w"), label: "", startDate: "", topics: [] }],
  );
  const [loose, setLoose] = useState<DraftTopic[]>(initial.loose);
  const [bib, setBib] = useState<DraftBib[]>(initial.bib);

  const updateWeek = (id: string, patch: Partial<DraftWeek>) =>
    setWeeks((list) => list.map((w) => (w.id === id ? { ...w, ...patch } : w)));

  function addWeek() {
    setWeeks((list) => {
      const last = list[list.length - 1];
      // A suggestion only: the student edits it when a week is not 7 days after the last.
      const startDate = last?.startDate ? shiftLocalDay(last.startDate, 7) : "";
      return [...list, { id: draftId("w"), label: "", startDate, topics: [] }];
    });
  }

  function save() {
    const topics: Topic[] = [];
    const keep = (t: DraftTopic) => {
      const title = t.title.trim();
      if (!title) return null;
      topics.push({ ...t.source, id: t.id, title, order: topics.length });
      return t.id;
    };
    const nextWeeks: Week[] = weeks.map((w, i) => {
      const index = i + 1;
      const base: Week = { ...w.source, id: w.id, index, label: w.label.trim() || `Semana ${index}`, topicIds: [] };
      delete base.startDate;
      if (w.startDate) base.startDate = w.startDate;
      base.topicIds = w.topics.map(keep).filter((id): id is string => !!id);
      return base;
    });
    loose.forEach(keep);
    const bibliography: BibItem[] = bib
      .filter((b) => b.raw.trim())
      .map((b) => (b.source && b.source.raw === b.raw.trim() ? b.source : { id: b.id, raw: b.raw.trim() }));
    const next = { ...materia, topics, weeks: nextWeeks, bibliography };
    if (onSave) {
      onSave(next);
      return;
    }
    saveMateria(next);
    onDone();
  }

  return (
    <div className="space-y-4">
      <section aria-labelledby="editor-weeks" className="space-y-3">
        <h2 id="editor-weeks" className="font-serif text-[18px] font-medium text-c-text">Semanas y temas</h2>
        {weeks.map((week, i) => {
          const title = `Semana ${i + 1}`;
          return (
            <div key={week.id} className="rounded-panel border border-c-border bg-c-surface p-3 sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[13px] font-semibold text-c-text">{title}</h3>
                <button
                  type="button"
                  onClick={() => setWeeks((list) => list.filter((w) => w.id !== week.id))}
                  aria-label={`Quitar ${title}`}
                  className="tap flex h-8 w-8 items-center justify-center rounded-btn text-c-muted transition-colors hover:bg-c-red-soft hover:text-c-red focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_170px]">
                <label className="block">
                  <span className={labelClass}>Nombre (opcional)</span>
                  <input
                    value={week.label}
                    onChange={(e) => updateWeek(week.id, { label: e.target.value })}
                    placeholder={title}
                    aria-label={`Nombre de ${title}`}
                    className={fieldClass}
                  />
                </label>
                <label className="block">
                  <span className={labelClass}>Empieza el (opcional)</span>
                  <input
                    type="date"
                    value={week.startDate}
                    onChange={(e) => updateWeek(week.id, { startDate: e.target.value })}
                    aria-label={`Inicio de ${title}`}
                    className={fieldClass}
                  />
                </label>
              </div>
              <TopicLines
                topics={week.topics}
                owner={title}
                onChange={(topics) => updateWeek(week.id, { topics })}
              />
            </div>
          );
        })}
        <button type="button" onClick={addWeek} className={secondaryButton}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Agregar semana
        </button>
      </section>

      {loose.length > 0 && (
        <section aria-labelledby="editor-loose" className="rounded-panel border border-c-border bg-c-surface p-3 sm:p-4">
          <h2 id="editor-loose" className="text-[13px] font-semibold text-c-text">Temas sin semana</h2>
          <TopicLines topics={loose} owner="Temas sin semana" onChange={setLoose} />
        </section>
      )}

      <section aria-labelledby="editor-bib" className="rounded-panel border border-c-border bg-c-surface p-3 sm:p-4">
        <h2 id="editor-bib" className="text-[13px] font-semibold text-c-text">Bibliografía</h2>
        <ul className="mt-2 space-y-2">
          {bib.map((item, i) => (
            <li key={item.id} className="flex items-center gap-2">
              <input
                value={item.raw}
                onChange={(e) => setBib((list) => list.map((b) => (b.id === item.id ? { ...b, raw: e.target.value } : b)))}
                placeholder="Autor, título, año"
                aria-label={`Libro o texto ${i + 1}`}
                className={fieldClass}
              />
              <RemoveButton label={`Quitar libro o texto ${i + 1}`} onClick={() => setBib((list) => list.filter((b) => b.id !== item.id))} />
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => setBib((list) => [...list, { id: draftId("b"), raw: "" }])}
          className={`${secondaryButton} mt-2`}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Agregar libro o texto
        </button>
      </section>

      <div className="sticky bottom-0 z-10 -mx-1 flex flex-col-reverse gap-2 border-t border-c-border bg-c-bg/95 px-1 py-3 backdrop-blur-sm sm:flex-row sm:justify-end">
        <button type="button" onClick={onDone} className={secondaryButton}>Cancelar</button>
        <button type="button" onClick={save} className={primaryButton}>Guardar programa</button>
      </div>
    </div>
  );
}

function TopicLines({ topics, owner, onChange }: { topics: DraftTopic[]; owner: string; onChange: (topics: DraftTopic[]) => void }) {
  return (
    <div className="mt-3">
      <p className={labelClass}>Temas</p>
      <ul className="space-y-2">
        {topics.map((topic, i) => (
          <li key={topic.id} className="flex items-center gap-2">
            <input
              value={topic.title}
              onChange={(e) => onChange(topics.map((t) => (t.id === topic.id ? { ...t, title: e.target.value } : t)))}
              placeholder="Ej. Leyes de Newton"
              aria-label={`Tema ${i + 1} de ${owner}`}
              className={fieldClass}
            />
            <RemoveButton label={`Quitar tema ${i + 1} de ${owner}`} onClick={() => onChange(topics.filter((t) => t.id !== topic.id))} />
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => onChange([...topics, { id: draftId("t"), title: "" }])}
        aria-label={`Agregar tema a ${owner}`}
        className="tap mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-btn px-2 text-[12px] font-medium text-c-blue transition-colors hover:bg-c-blue-soft focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        Agregar tema
      </button>
    </div>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="tap flex h-10 w-10 shrink-0 items-center justify-center rounded-btn text-c-muted transition-colors hover:bg-c-red-soft hover:text-c-red focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring"
    >
      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}
