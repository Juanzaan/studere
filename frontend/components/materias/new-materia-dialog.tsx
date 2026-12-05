"use client";

import { useState } from "react";
import Link from "next/link";
import { createMateria, currentSemester, semesterLabel } from "@/lib/materias";
import type { SemesterPeriod } from "@/lib/materia-types";
import { DialogActions, DialogShell, fieldClass, labelClass, primaryButton, secondaryButton } from "@/components/materias/dialog-shell";

/** The materia page's path; ids derived from a subject carry ":" and spaces. */
export function materiaHref(id: string, hash = ""): string {
  return `/materias/${encodeURIComponent(id)}${hash}`;
}

const PERIODS: SemesterPeriod[] = ["1", "2", "anual", "verano"];

/**
 * "Nueva materia": name and semester. A subject that already has classes
 * keeps them (see `createMateria`); a name already in use links to that materia.
 */
export function NewMateriaDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const now = currentSemester();
  const [name, setName] = useState("");
  const [period, setPeriod] = useState<SemesterPeriod>(now.period);
  const [year, setYear] = useState(now.year);
  const [error, setError] = useState<{ text: string; id?: string } | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const result = createMateria(name, { year, period });
    if (result.ok) {
      onCreated(result.id);
      return;
    }
    setError(
      result.error === "empty"
        ? { text: "Escribí el nombre de la materia." }
        : { text: "Ya tenés una materia con ese nombre.", id: result.id },
    );
  }

  return (
    <DialogShell title="Nueva materia" description="Una carpeta para sus clases, su programa y su bibliografía." onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="space-y-3">
          <label className="block">
            <span className={labelClass}>Nombre</span>
            <input
              data-autofocus
              value={name}
              onChange={(e) => { setName(e.target.value); setError(null); }}
              placeholder="Ej. Física I"
              maxLength={120}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "new-materia-error" : undefined}
              className={fieldClass}
            />
          </label>
          <div className="grid grid-cols-[1fr_96px] gap-2">
            <label className="block">
              <span className={labelClass}>Período</span>
              <select value={period} onChange={(e) => setPeriod(e.target.value as SemesterPeriod)} className={fieldClass}>
                {PERIODS.map((p) => (
                  <option key={p} value={p}>{semesterLabel({ year, period: p }).replace(` ${year}`, "")}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className={labelClass}>Año</span>
              <input
                type="number"
                inputMode="numeric"
                min={2000}
                max={2100}
                value={year}
                onChange={(e) => setYear(Number(e.target.value) || now.year)}
                className={fieldClass}
              />
            </label>
          </div>
          {error && (
            <p id="new-materia-error" role="alert" className="text-[12px] text-c-red">
              {error.text}{" "}
              {error.id && (
                <Link href={materiaHref(error.id)} onClick={onClose} className="font-medium underline underline-offset-2">
                  Abrirla
                </Link>
              )}
            </p>
          )}
        </div>
        <DialogActions>
          <button type="button" onClick={onClose} className={secondaryButton}>Cancelar</button>
          <button type="submit" className={primaryButton}>Crear materia</button>
        </DialogActions>
      </form>
    </DialogShell>
  );
}
