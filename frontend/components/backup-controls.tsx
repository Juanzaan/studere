"use client";

import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { useToastContext } from "@/components/toast-provider";
import { backupFileName, exportBackup, importBackup } from "@/lib/backup";

const buttonClass =
  "tap inline-flex items-center gap-[5px] rounded-btn border border-c-border bg-c-surface px-[10px] py-[5px] text-[12px] font-medium text-c-text transition-colors hover:bg-c-surface-2 disabled:cursor-not-allowed disabled:opacity-50";

/**
 * "Exportar copia" downloads everything this account keeps in the browser as
 * one file; "Importar copia" merges such a file back (newest copy of each
 * class wins, deletions are kept).
 */
export function BackupControls() {
  const toast = useToastContext();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function handleExport() {
    setBusy(true);
    try {
      const blob = await exportBackup();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = backupFileName();
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error("No se pudo exportar", "Probá de nuevo en un momento.");
    } finally {
      setBusy(false);
    }
  }

  async function handleImport(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const { added, updated } = await importBackup(file);
      toast.success("Copia importada", `Se agregaron ${added} clases, se actualizaron ${updated}.`);
    } catch (error) {
      toast.error("No se pudo importar", error instanceof Error ? error.message : "Probá con otro archivo.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={buttonClass} onClick={handleExport} disabled={busy}>
        <Download className="h-[12px] w-[12px]" aria-hidden="true" />
        Exportar copia
      </button>
      <button type="button" className={buttonClass} onClick={() => inputRef.current?.click()} disabled={busy}>
        <Upload className="h-[12px] w-[12px]" aria-hidden="true" />
        Importar copia
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        aria-label="Archivo de copia"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => void handleImport(event.target.files?.[0])}
      />
    </div>
  );
}
