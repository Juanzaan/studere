/**
 * The recorder creates classes too: same materia picker, class date and week
 * as the composer (materias, Task 6).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ getToken: vi.fn().mockResolvedValue("t") }) }));
vi.mock("@/lib/audio-capture", () => ({
  startAudioCapture: vi.fn().mockResolvedValue(undefined),
  stopAudioCapture: vi.fn().mockResolvedValue({ blob: new Blob(["x"], { type: "audio/webm" }), mimeType: "audio/webm" }),
  cancelAudioCapture: vi.fn(),
  isRecording: () => false,
}));
vi.mock("@/lib/api", () => ({
  transcribeAudio: vi.fn().mockResolvedValue({
    text: "El circuito RC carga el capacitor de forma exponencial con la constante de tiempo.",
    segments: [{ start: 0, text: "El circuito RC carga el capacitor de forma exponencial con la constante de tiempo." }],
  }),
  generateStudySession: vi.fn().mockResolvedValue({
    summary: "## Resumen\n\nCircuitos RC y su constante de tiempo. Ejemplos.",
    keyConcepts: [],
    flashcards: [],
    quiz: [],
    actionItems: [],
    insights: [],
  }),
}));
const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };
vi.mock("@/components/toast-provider", () => ({ useToastContext: () => toast }));

import { AudioRecorderWidget } from "@/components/audio-recorder-widget";
import { generateStudySession } from "@/lib/api";
import { saveMateria } from "@/lib/materias";
import { getSessions } from "@/lib/storage";
import { resetStorageForTests } from "@/lib/storage-cache";
import type { Materia } from "@/lib/materia-types";

const FISICA: Materia = {
  id: "m1",
  name: "Física II",
  semester: { year: 2026, period: "2" },
  createdAt: "2026-08-01T12:00:00.000Z",
  updatedAt: "2026-08-01T12:00:00.000Z",
  topics: [],
  weeks: [
    { id: "w1", index: 1, label: "Semana 1", startDate: "2026-11-23", topicIds: [] },
    { id: "w2", index: 2, label: "Semana 2", startDate: "2026-11-30", topicIds: [] },
  ],
  bibliography: [],
};

describe("AudioRecorderWidget: materia, class date and week", () => {
  beforeEach(() => {
    resetStorageForTests();
    localStorage.clear();
    push.mockClear();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 5, 12));
    saveMateria(FISICA);
  });
  afterEach(() => vi.useRealTimers());

  it("replaces the free-text subject with the picker, date and week", () => {
    render(<AudioRecorderWidget />);
    expect(screen.queryByPlaceholderText("Ej. Historia económica")).toBeNull();
    expect(screen.getByRole("combobox", { name: "Materia" })).toBeInTheDocument();
    expect(screen.getByLabelText("Fecha de la clase")).toHaveValue("2026-12-05");
  });

  it("stores the chosen materia, class date, week and talkedAbout on the new class", async () => {
    render(<AudioRecorderWidget initialMateriaId="m1" />);
    expect(screen.getByRole("combobox", { name: "Semana" })).toHaveValue("w2");
    fireEvent.click(screen.getByRole("button", { name: /Iniciar grabación/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Detener y crear sesión/ }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const [saved] = getSessions();
    expect(saved).toMatchObject({
      materiaId: "m1",
      course: "Física II",
      classDate: "2026-12-05",
      weekId: "w2",
      weekPlacement: "ai",
      talkedAbout: "Circuitos RC y su constante de tiempo.",
    });
  });

  it("sends the week's topics and stores the ones the AI names", async () => {
    saveMateria({
      ...FISICA,
      topics: [{ id: "t1", title: "Circuitos RC", order: 0 }, { id: "t2", title: "Inducción", order: 1 }],
      weeks: [
        { id: "w1", index: 1, label: "Semana 1", startDate: "2026-11-23", topicIds: ["t2"] },
        { id: "w2", index: 2, label: "Semana 2", startDate: "2026-11-30", topicIds: ["t1"] },
      ],
    });
    vi.mocked(generateStudySession).mockResolvedValueOnce({
      summary: "## Resumen\n\nCircuitos RC.",
      keyConcepts: [], flashcards: [], quiz: [], actionItems: [], insights: [],
      mindMap: { id: "root", label: "x", children: [] },
      topicIds: ["t1", "t2"],
    });
    render(<AudioRecorderWidget initialMateriaId="m1" />);
    fireEvent.click(screen.getByRole("button", { name: /Iniciar grabación/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Detener y crear sesión/ }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(vi.mocked(generateStudySession).mock.calls.at(-1)![0]).toMatchObject({ topics: [{ id: "t1", title: "Circuitos RC" }] });
    const [saved] = getSessions();
    expect(saved).toMatchObject({ weekId: "w2", topicIds: ["t1"], topicsPlacement: "ai" });
  });

  it("a recording that runs past midnight keeps the day it started", async () => {
    vi.setSystemTime(new Date(2026, 11, 5, 23, 40));
    render(<AudioRecorderWidget />);
    fireEvent.click(screen.getByRole("button", { name: /Iniciar grabación/ }));
    const stop = await screen.findByRole("button", { name: /Detener y crear sesión/ });
    vi.setSystemTime(new Date(2026, 11, 6, 0, 20));
    fireEvent.click(stop);
    await waitFor(() => expect(push).toHaveBeenCalled());
    const [saved] = getSessions();
    expect(saved.classDate).toBe("2026-12-05");
  });

  it("a recording started after midnight on a page opened before it takes the new day", async () => {
    vi.setSystemTime(new Date(2026, 11, 5, 23, 40));
    render(<AudioRecorderWidget />);
    vi.setSystemTime(new Date(2026, 11, 6, 0, 10));
    fireEvent.click(screen.getByRole("button", { name: /Iniciar grabación/ }));
    const stop = await screen.findByRole("button", { name: /Detener y crear sesión/ });
    vi.setSystemTime(new Date(2026, 11, 6, 1, 0));
    fireEvent.click(stop);
    await waitFor(() => expect(push).toHaveBeenCalled());
    const [saved] = getSessions();
    expect(saved.classDate).toBe("2026-12-06");
  });

  it("a date the student picked stays as picked when the recording starts", async () => {
    vi.setSystemTime(new Date(2026, 11, 5, 23, 40));
    render(<AudioRecorderWidget />);
    fireEvent.change(screen.getByLabelText("Fecha de la clase"), { target: { value: "2026-12-01" } });
    vi.setSystemTime(new Date(2026, 11, 6, 0, 10));
    fireEvent.click(screen.getByRole("button", { name: /Iniciar grabación/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Detener y crear sesión/ }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const [saved] = getSessions();
    expect(saved.classDate).toBe("2026-12-01");
  });

  it('writes "Sin materia" explicitly', async () => {
    render(<AudioRecorderWidget />);
    fireEvent.click(screen.getByRole("button", { name: /Iniciar grabación/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Detener y crear sesión/ }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const [saved] = getSessions();
    expect(saved.materiaId).toBe("");
    expect(saved.course).toBe("");
  });
  it("a typed but unconfirmed new materia is created when the recording stops and the class goes there", async () => {
    render(<AudioRecorderWidget initialMateriaId="m1" />);
    fireEvent.change(screen.getByRole("combobox", { name: "Materia" }), { target: { value: "__nueva__" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Nombre de la materia" }), { target: { value: "Óptica" } });
    fireEvent.click(screen.getByRole("button", { name: /Iniciar grabación/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Detener y crear sesión/ }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const [saved] = getSessions();
    expect(saved.course).toBe("Óptica");
    expect(saved.materiaId).toMatch(/^m_/);
  });

  it("an open new materia panel with an empty name blocks the recording start", async () => {
    const { startAudioCapture } = await import("@/lib/audio-capture");
    vi.mocked(startAudioCapture).mockClear();
    render(<AudioRecorderWidget />);
    fireEvent.change(screen.getByRole("combobox", { name: "Materia" }), { target: { value: "__nueva__" } });
    fireEvent.click(screen.getByRole("button", { name: /Iniciar grabación/ }));
    expect(screen.getByRole("alert")).toHaveTextContent("Escribí el nombre de la materia o cancelá.");
    expect(startAudioCapture).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Detener y crear sesión/ })).toBeNull();
  });
});
