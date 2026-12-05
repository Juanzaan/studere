"use client";

import { useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { createMateria, currentSemester, getMateria, isCurrentSemester, semesterLabel, weekForDate } from "@/lib/materias";
import type { Materia } from "@/lib/materia-types";
import { localDayKey } from "@/lib/local-date";
import { useMaterias } from "@/src/shared/hooks/useMaterias";

/** Select value of the "Nueva materia…" option (never a materia id: those are `m_…` or `course:…`). */
export const NEW_MATERIA_OPTION = "__nueva__";

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Where a new class goes: written on the class as given (see `createStudySession`). */
export type ClassPlacement = {
  /** `""` is "Sin materia". */
  materiaId: string;
  /** The materia's name (the class's display subject), `""` without one. */
  course: string;
  classDate: string;
  weekId?: string;
  weekPlacement: "ai" | "user";
};

const noSubscribe = () => () => {};
/** Today's local day; `""` on the server, which does not know the student's time zone. */
function useToday(): string {
  return useSyncExternalStore(noSubscribe, () => localDayKey(new Date()), () => "");
}

/**
 * State of the materia picker, class date and week of a new class.
 *
 * The class date defaults to the local day the form opened on, frozen so an
 * untouched date does not become the next day after midnight; a recording
 * calls `startClockDate()` to move it to the day the recording starts. A
 * date the student picked stays as picked.
 *
 * The week follows the class date (`weekForDate`) until the student picks one
 * by hand; a pick that differs from the suggestion is placed by the student
 * (`weekPlacement: "user"`) and never moved by the AI. Changing the materia
 * drops the pick. An `initialMateriaId` that names no materia (a stale link)
 * falls back to "Sin materia".
 */
export function useClassPlacement(initialMateriaId = "") {
  const materias = useMaterias();
  const today = useToday();
  const [materiaId, setMateriaIdState] = useState(initialMateriaId);
  const [initial, setInitial] = useState(initialMateriaId);
  const [dateInput, setDateInput] = useState<string | null>(null);
  // The default day, frozen at its first client value ("" on the server).
  const [defaultDay, setDefaultDay] = useState("");
  if (!defaultDay && today) setDefaultDay(today);
  const [weekChoice, setWeekChoice] = useState<string | null>(null);
  // "Nueva materia…" panel: open, the typed name, and its inline message.
  const [creating, setCreatingState] = useState(false);
  const [newName, setNewNameState] = useState("");
  const [newError, setNewError] = useState("");

  // A new preselection (the dashboard opened from another materia) replaces the pick.
  if (initial !== initialMateriaId) {
    setInitial(initialMateriaId);
    setMateriaIdState(initialMateriaId);
    setWeekChoice(null);
  }

  const materia: Materia | null = (materiaId && materias?.find((m) => m.id === materiaId)) || null;
  const classDate = dateInput ?? (defaultDay || today);
  const suggested = materia && DAY_KEY.test(classDate) ? weekForDate(materia, classDate) : null;
  const suggestedId = suggested?.id ?? "";
  const weekId = materia ? (weekChoice ?? suggestedId) : "";
  const hasDatedWeeks = !!materia?.weeks.some((week) => week.startDate);

  function setMateriaId(id: string) {
    setMateriaIdState(id);
    setWeekChoice(null);
  }

  function setCreating(open: boolean) {
    setCreatingState(open);
    setNewError("");
    if (!open) setNewNameState("");
  }

  function setNewName(name: string) {
    setNewNameState(name);
    setNewError("");
  }

  /**
   * Create the materia typed in the "Nueva materia…" panel (in the current
   * semester; a name already used this semester gives that materia) and
   * select it. Null, with the message shown, when the name is empty.
   */
  function confirmNewMateria(emptyMessage = "Escribí el nombre de la materia."): Materia | null {
    const result = createMateria(newName, currentSemester());
    const id = result.ok || result.error === "duplicate" ? result.id : null;
    const created = id ? getMateria(id) : null;
    if (!created) {
      setNewError(emptyMessage);
      return null;
    }
    setMateriaId(created.id);
    setCreating(false);
    return created;
  }

  function placementFor(target: Materia | null, choice: string | null): ClassPlacement {
    const date = DAY_KEY.test(classDate) ? classDate : localDayKey(new Date());
    const suggestion = target ? weekForDate(target, date)?.id ?? "" : "";
    const week = target ? choice ?? suggestion : "";
    return {
      materiaId: target?.id ?? "",
      course: target?.name ?? "",
      classDate: date,
      weekId: week || undefined,
      weekPlacement: target && choice !== null && choice !== suggestion ? "user" : "ai",
    };
  }

  /**
   * The placement to write on the class, read at submit time (or when a
   * recording stops). With the "Nueva materia…" panel open, the class goes
   * where the screen shows: the typed materia is created now; with no name
   * typed the message asks for one and this returns null (do not create the class).
   */
  function placement(): ClassPlacement | null {
    if (creating) {
      const created = confirmNewMateria(PENDING_EMPTY);
      return created ? placementFor(created, null) : null;
    }
    return placementFor(materia, weekChoice);
  }

  /** Whether a class can start being made now (a recording, say): false, with the message, while the panel is open with no name. */
  function canStart(): boolean {
    if (creating && !newName.trim()) {
      setNewError(PENDING_EMPTY);
      return false;
    }
    return true;
  }

  return {
    materias,
    materia,
    classDate,
    setClassDate: (value: string) => setDateInput(value),
    /** An untouched default date becomes today's local day (a recording starts now). Returns the class date. */
    startClockDate: (): string => {
      if (dateInput !== null) return dateInput;
      const day = localDayKey(new Date());
      setDefaultDay(day);
      return day;
    },
    weekId,
    setWeekId: (value: string) => setWeekChoice(value),
    hasDatedWeeks,
    setMateriaId,
    creating,
    setCreating,
    newName,
    setNewName,
    newError,
    confirmNewMateria,
    placement,
    canStart,
  };
}

const PENDING_EMPTY = "Escribí el nombre de la materia o cancelá.";

export type ClassPlacementState = ReturnType<typeof useClassPlacement>;

// 16 px on phones (no zoom on focus in iOS Safari) and 44 px tall targets;
// the composer's compact size from lg up.
const fieldClass =
  "h-11 w-full rounded-input border border-c-border bg-c-surface-2 px-3 text-[16px] text-c-text outline-hidden placeholder:text-c-muted focus:border-c-blue-border disabled:cursor-not-allowed disabled:opacity-50 lg:h-9 lg:text-[12px]";
const labelClass = "block text-[10px] font-medium uppercase tracking-wide text-c-muted";
const smallButton =
  "tap inline-flex min-h-11 items-center justify-center rounded-btn px-3 text-[13px] font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring lg:min-h-8 lg:text-[12px]";

/**
 * Materia picker ("Sin materia", this semester's materias, then the others,
 * and "Nueva materia…" inline), "Fecha de la clase" and the week. Native
 * controls: fast on phones and fine with the keyboard.
 */
export function ClassPlacementFields({ state, disabled = false }: { state: ClassPlacementState; disabled?: boolean }) {
  const {
    materias, materia, classDate, setClassDate, weekId, setWeekId, hasDatedWeeks, setMateriaId,
    creating, setCreating, newName: name, setNewName: setName, newError: error, confirmNewMateria,
  } = state;

  const now = new Date();
  const current = (materias ?? []).filter((m) => isCurrentSemester(m.semester, now));
  const others = (materias ?? []).filter((m) => !isCurrentSemester(m.semester, now));
  const weeks = materia ? [...materia.weeks].sort((a, b) => a.index - b.index) : [];

  const create = () => void confirmNewMateria();

  function onNameKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      // Inside the class form: Enter creates the materia, not the class.
      event.preventDefault();
      create();
    } else if (event.key === "Escape") {
      event.preventDefault();
      setCreating(false);
    }
  }

  return (
    <div className="space-y-3">
      <label className="block space-y-1.5">
        <span className={labelClass}>Materia</span>
        <select
          value={creating ? NEW_MATERIA_OPTION : (materia?.id ?? "")}
          onChange={(event) => {
            if (event.target.value === NEW_MATERIA_OPTION) {
              setCreating(true);
              return;
            }
            setCreating(false);
            setMateriaId(event.target.value);
          }}
          disabled={disabled}
          className={fieldClass}
        >
          <option value="">Sin materia</option>
          {current.map((m) => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
          {others.length > 0 && (
            <optgroup label="Otros semestres">
              {others.map((m) => (
                <option key={m.id} value={m.id}>{`${m.name} (${semesterLabel(m.semester)})`}</option>
              ))}
            </optgroup>
          )}
          <option value={NEW_MATERIA_OPTION}>Nueva materia…</option>
        </select>
      </label>

      {creating && (
        <div className="space-y-1.5 rounded-input border border-c-border bg-c-surface p-3">
          <label className="block space-y-1.5">
            <span className={labelClass}>Nombre de la materia</span>
            <input
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={onNameKey}
              placeholder="Ej. Física I"
              maxLength={120}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "composer-new-materia-error" : undefined}
              className={fieldClass}
            />
          </label>
          <p className="text-[11px] text-c-muted">Se crea en el {semesterLabel(currentSemester())}.</p>
          {error && (
            <p id="composer-new-materia-error" role="alert" className="text-[12px] text-c-red">{error}</p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={create} className={`${smallButton} border border-c-blue-border bg-c-blue-soft text-c-blue hover:opacity-90`}>
              Crear materia
            </button>
            <button
              type="button"
              onClick={() => setCreating(false)}
              className={`${smallButton} border border-c-border text-c-muted hover:bg-c-surface-2 hover:text-c-text`}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-3 min-[420px]:grid-cols-2">
        <label className="block space-y-1.5">
          <span className={labelClass}>Fecha de la clase</span>
          <input
            type="date"
            value={classDate}
            onChange={(event) => setClassDate(event.target.value)}
            disabled={disabled}
            required
            className={fieldClass}
          />
        </label>
        {materia && weeks.length > 0 && (
          <label className="block space-y-1.5">
            <span className={labelClass}>Semana</span>
            <select value={weekId} onChange={(event) => setWeekId(event.target.value)} disabled={disabled} className={fieldClass}>
              <option value="">{hasDatedWeeks ? "Sin semana" : "Que la elija la IA"}</option>
              {weeks.map((week) => (
                <option key={week.id} value={week.id}>
                  {week.label === `Semana ${week.index}` ? week.label : `Semana ${week.index} · ${week.label}`}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {materia && !hasDatedWeeks && (
        <p className="text-[11px] text-c-muted">La semana se elige al generar</p>
      )}
    </div>
  );
}
