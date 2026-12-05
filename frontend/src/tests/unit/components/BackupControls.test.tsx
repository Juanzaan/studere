import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };
vi.mock("@/components/toast-provider", () => ({ useToastContext: () => toast }));

const importBackup = vi.fn();
const exportBackup = vi.fn();
vi.mock("@/lib/backup", () => ({
  importBackup: (file: File) => importBackup(file),
  exportBackup: () => exportBackup(),
  backupFileName: () => "studere-copia-2026-12-05.json",
}));

import { BackupControls } from "@/components/backup-controls";

describe("BackupControls", () => {
  beforeEach(() => vi.clearAllMocks());

  it("offers export and import", () => {
    render(<BackupControls />);
    expect(screen.getByRole("button", { name: "Exportar copia" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Importar copia" })).toBeInTheDocument();
  });

  it("reports what an import added and updated", async () => {
    importBackup.mockResolvedValue({ added: 3, updated: 1, skipped: 2 });
    render(<BackupControls />);
    const input = screen.getByLabelText("Archivo de copia") as HTMLInputElement;
    const file = new File(["{}"], "copia.json", { type: "application/json" });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(importBackup).toHaveBeenCalledWith(file);
    expect(toast.success.mock.calls[0][1]).toBe("Se agregaron 3 clases, se actualizaron 1.");
  });

  it("says so when the file is not a copy", async () => {
    importBackup.mockRejectedValue(new Error("El archivo no es una copia de Studere."));
    render(<BackupControls />);
    fireEvent.change(screen.getByLabelText("Archivo de copia"), {
      target: { files: [new File(["x"], "x.json")] },
    });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No se pudo importar", "El archivo no es una copia de Studere."));
  });
});
