/**
 * The composer's materia picker, class date and week (materias, Task 6),
 * against the real storage and session builder.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ getToken: vi.fn().mockResolvedValue("t") }) }));
vi.mock("@/src/shared/hooks/useAnimations", () => ({ useScaleBounce: vi.fn() }));
const generate = vi.fn();
vi.mock("@/lib/api", () => ({
  transcribeAudio: vi.fn(),
  readBoardPhoto: vi.fn(),
  generateStudySession: (...args: unknown[]) => generate(...args),
}));
const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };
vi.mock("@/components/toast-provider", () => ({ useToastContext: () => toast }));

import { SessionComposerCard } from "@/components/session-composer-card";
import { getMaterias, saveMateria } from "@/lib/materias";
import type { Materia } from "@/lib/materia-types";
import { getSessions } from "@/lib/storage";
import { resetStorageForTests } from "@/lib/storage-cache";

function materia(overrides: Partial<Materia> = {}): Materia {
  return {
    id: "m1",
    name: "Física I",
    semester: { year: 2026, period: "1" },
    createdAt: "2026-03-01T12:00:00.000Z",
    updatedAt: "2026-03-01T12:00:00.000Z",
    topics: [],
    weeks: [
      { id: "w1", index: 1, label: "Semana 1", startDate: "2026-03-02", topicIds: [] },
      { id: "w2", index: 2, label: "Semana 2", startDate: "2026-03-09", topicIds: [] },
      { id: "w3", index: 3, label: "Semana 3", startDate: "2026-03-16", topicIds: [] },
    ],
    bibliography: [],
    ...overrides,
  };
}

const NOTES = "La segunda ley de Newton relaciona la fuerza con la masa y la aceleración del cuerpo.";

const materiaSelect = () => screen.getByRole("combobox", { name: "Materia" }) as HTMLSelectElement;
const weekSelect = () => screen.getByRole("combobox", { name: "Semana" }) as HTMLSelectElement;
const dateInput = () => screen.getByLabelText("Fecha de la clase") as HTMLInputElement;

function fillTitle(title = "Clase de dinámica") {
  fireEvent.change(screen.getByPlaceholderText("Ej. Marketing digital — clase 3"), { target: { value: title } });
}
function fillNotes() {
  fireEvent.change(screen.getByPlaceholderText(/^Pegá apuntes/), { target: { value: NOTES } });
}
async function submitAndRead(title = "Clase de dinámica") {
  fireEvent.click(screen.getByRole("button", { name: /^(Crear sesión|Crear con IA|Creando)/ }));
  await waitFor(() => expect(push).toHaveBeenCalled());
  return getSessions().find((s) => s.title === title)!;
}

describe("SessionComposerCard: materia, class date and week", () => {
  beforeEach(() => {
    resetStorageForTests();
    localStorage.clear();
    push.mockClear();
    generate.mockReset();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 5, 21, 30));
    saveMateria(materia());
  });
  afterEach(() => vi.useRealTimers());

  it('offers "Sin materia" and the materias, and the date defaults to the local day', () => {
    saveMateria(materia({ id: "m3", name: "Biología", semester: { year: 2026, period: "2" }, weeks: [] }));
    render(<SessionComposerCard mode="upload" />);
    const options = within(materiaSelect()).getAllByRole("option").map((o) => o.textContent);
    expect(options[0]).toBe("Sin materia");
    // This semester's materias first.
    expect(options[1]).toBe("Biología");
    // A past semester's materia is listed after this semester's, with its semester.
    expect(options).toContain("Física I (1er semestre 2026)");
    expect(options).toContain("Nueva materia…");
    expect(materiaSelect().value).toBe("");
    // 21:30 local: a UTC slice would say the 6th in UTC-3; the local day is the 5th.
    expect(dateInput().value).toBe("2026-12-05");
  });

  it("a composer opened before midnight keeps that day when the class is made after it", async () => {
    vi.setSystemTime(new Date(2026, 11, 5, 23, 58));
    render(<SessionComposerCard mode="upload" />);
    expect(dateInput().value).toBe("2026-12-05");
    vi.setSystemTime(new Date(2026, 11, 6, 0, 5));
    fillTitle();
    fillNotes();
    expect(dateInput().value).toBe("2026-12-05");
    const saved = await submitAndRead();
    expect(saved.classDate).toBe("2026-12-05");
  });

  it("a date the student picked stays as picked across midnight", async () => {
    vi.setSystemTime(new Date(2026, 11, 5, 23, 58));
    render(<SessionComposerCard mode="upload" />);
    fireEvent.change(dateInput(), { target: { value: "2026-12-03" } });
    vi.setSystemTime(new Date(2026, 11, 6, 0, 5));
    fillTitle();
    fillNotes();
    expect(dateInput().value).toBe("2026-12-03");
    const saved = await submitAndRead();
    expect(saved.classDate).toBe("2026-12-03");
  });

  it("picking a materia with dated weeks and the date 2026-03-12 preselects week 2", () => {
    render(<SessionComposerCard mode="upload" />);
    fireEvent.change(materiaSelect(), { target: { value: "m1" } });
    fireEvent.change(dateInput(), { target: { value: "2026-03-12" } });
    expect(weekSelect().value).toBe("w2");
    expect(screen.queryByText("La semana se elige al generar")).toBeNull();
  });

  it("keeping the suggested week leaves the placement to the AI", async () => {
    render(<SessionComposerCard mode="upload" />);
    fillTitle();
    fireEvent.change(materiaSelect(), { target: { value: "m1" } });
    fireEvent.change(dateInput(), { target: { value: "2026-03-12" } });
    fireEvent.click(screen.getByText("Con IA", { exact: true }));
    const saved = await submitAndRead();
    expect(saved.weekId).toBe("w2");
    expect(saved.weekPlacement).toBe("ai");
  });

  it('changing the week marks weekPlacement "user"', async () => {
    render(<SessionComposerCard mode="upload" />);
    fillTitle();
    fireEvent.change(materiaSelect(), { target: { value: "m1" } });
    fireEvent.change(dateInput(), { target: { value: "2026-03-12" } });
    fireEvent.change(weekSelect(), { target: { value: "w3" } });
    fireEvent.click(screen.getByText("Con IA", { exact: true }));
    const saved = await submitAndRead();
    expect(saved.weekId).toBe("w3");
    expect(saved.weekPlacement).toBe("user");
  });

  it("a preselected materia (from ?materia=) comes chosen", () => {
    render(<SessionComposerCard mode="upload" initialMateriaId="m1" />);
    expect(materiaSelect().value).toBe("m1");
  });

  it("an unknown preselected materia falls back to Sin materia", () => {
    render(<SessionComposerCard mode="upload" initialMateriaId="m-gone" />);
    expect(materiaSelect().value).toBe("");
  });

  it("a new class stores materiaId, classDate, course = materia name and talkedAbout from the summary", async () => {
    generate.mockResolvedValue({
      summary: "## Resumen\n\n**La segunda ley** vincula fuerza y aceleración. Después vimos planos inclinados.",
      keyConcepts: [],
      flashcards: [],
      quiz: [],
      actionItems: [],
      insights: [],
    });
    render(<SessionComposerCard mode="upload" initialMateriaId="m1" />);
    fillTitle();
    fillNotes();
    fireEvent.change(dateInput(), { target: { value: "2026-03-12" } });
    const saved = await submitAndRead();
    expect(saved.materiaId).toBe("m1");
    expect(saved.course).toBe("Física I");
    expect(saved.classDate).toBe("2026-03-12");
    expect(saved.talkedAbout).toBe("La segunda ley vincula fuerza y aceleración.");
  });

  it("sends the week's topics with the transcript and files the class under the topics the AI names", async () => {
    saveMateria(materia({
      topics: [
        { id: "t1", title: "Cinemática", order: 0 },
        { id: "t2", title: "Leyes de Newton", order: 1 },
        { id: "t3", title: "Rozamiento", order: 2 },
      ],
      weeks: [
        { id: "w1", index: 1, label: "Semana 1", startDate: "2026-03-02", topicIds: ["t1"] },
        { id: "w2", index: 2, label: "Semana 2", startDate: "2026-03-09", topicIds: ["t2", "t3"] },
      ],
    }));
    generate.mockResolvedValue({
      summary: "## Resumen\n\nLa segunda ley vincula fuerza y aceleración.",
      keyConcepts: [], flashcards: [], quiz: [], actionItems: [], insights: [],
      topicIds: ["t2", "t1", "nope"],
      weekIndex: 1,
    });
    render(<SessionComposerCard mode="upload" initialMateriaId="m1" />);
    fillTitle();
    fillNotes();
    fireEvent.change(dateInput(), { target: { value: "2026-03-12" } });
    const saved = await submitAndRead();
    expect(generate).toHaveBeenCalledTimes(1);
    expect(generate.mock.calls[0][0]).toMatchObject({
      topics: [{ id: "t2", title: "Leyes de Newton" }, { id: "t3", title: "Rozamiento" }],
    });
    expect(generate.mock.calls[0][0]).not.toHaveProperty("pickWeek");
    // t1 was not sent (another week); the dated week stays w2 whatever weekIndex says.
    expect(saved).toMatchObject({ weekId: "w2", weekPlacement: "ai", topicIds: ["t2"], topicsPlacement: "ai" });
  });

  it("without dated weeks the AI picks the week too", async () => {
    saveMateria(materia({
      id: "m2",
      name: "Química",
      topics: [
        { id: "q1", title: "Estequiometría", order: 0 },
        { id: "q2", title: "Soluciones", order: 1 },
      ],
      weeks: [
        { id: "u1", index: 1, label: "Unidad 1", topicIds: ["q1"] },
        { id: "u2", index: 2, label: "Unidad 2", topicIds: ["q2"] },
      ],
    }));
    generate.mockResolvedValue({
      summary: "## Resumen\n\nPreparamos soluciones molares.",
      keyConcepts: [], flashcards: [], quiz: [], actionItems: [], insights: [],
      topicIds: ["q2"],
      weekIndex: 2,
    });
    render(<SessionComposerCard mode="upload" initialMateriaId="m2" />);
    fillTitle();
    fillNotes();
    const saved = await submitAndRead();
    expect(generate.mock.calls[0][0]).toMatchObject({
      topics: [{ id: "q1", title: "Estequiometría", week: 1 }, { id: "q2", title: "Soluciones", week: 2 }],
      pickWeek: true,
    });
    expect(saved).toMatchObject({ weekId: "u2", weekPlacement: "ai", topicIds: ["q2"], topicsPlacement: "ai" });
  });

  it("a week the student picked by hand is kept, and no week is asked for", async () => {
    saveMateria(materia({
      id: "m2",
      name: "Química",
      topics: [{ id: "q1", title: "Estequiometría", order: 0 }, { id: "q2", title: "Soluciones", order: 1 }],
      weeks: [
        { id: "u1", index: 1, label: "Unidad 1", topicIds: ["q1"] },
        { id: "u2", index: 2, label: "Unidad 2", topicIds: ["q2"] },
      ],
    }));
    generate.mockResolvedValue({
      summary: "## Resumen\n\nEstequiometría básica.",
      keyConcepts: [], flashcards: [], quiz: [], actionItems: [], insights: [],
      topicIds: ["q1"],
      weekIndex: 2,
    });
    render(<SessionComposerCard mode="upload" initialMateriaId="m2" />);
    fillTitle();
    fillNotes();
    fireEvent.change(weekSelect(), { target: { value: "u1" } });
    const saved = await submitAndRead();
    expect(generate.mock.calls[0][0]).toMatchObject({ topics: [{ id: "q1", title: "Estequiometría" }] });
    expect(generate.mock.calls[0][0]).not.toHaveProperty("pickWeek");
    expect(saved).toMatchObject({ weekId: "u1", weekPlacement: "user", topicIds: ["q1"], topicsPlacement: "ai" });
  });

  it('"Sin materia" is written as an empty materiaId and an empty course', async () => {
    render(<SessionComposerCard mode="upload" />);
    fillTitle("Suelta");
    fireEvent.click(screen.getByText("Con IA", { exact: true }));
    const saved = await submitAndRead("Suelta");
    expect(saved.materiaId).toBe("");
    expect(saved.course).toBe("");
    expect(saved.classDate).toBe("2026-12-05");
  });

  it('a materia without dated weeks says "La semana se elige al generar"', () => {
    saveMateria(materia({ id: "m2", name: "Química", weeks: [{ id: "u1", index: 1, label: "Unidad 1", topicIds: [] }] }));
    render(<SessionComposerCard mode="upload" />);
    fireEvent.change(materiaSelect(), { target: { value: "m2" } });
    expect(screen.getByText("La semana se elige al generar")).toBeInTheDocument();
  });

  it('"Nueva materia" creates one in the current semester and selects it', () => {
    render(<SessionComposerCard mode="upload" />);
    fireEvent.change(materiaSelect(), { target: { value: "__nueva__" } });
    const name = screen.getByRole("textbox", { name: "Nombre de la materia" });
    fireEvent.change(name, { target: { value: "Análisis II" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear materia" }));
    const created = getMaterias().find((m) => m.name === "Análisis II")!;
    expect(created.semester).toEqual({ year: 2026, period: "2" });
    expect(materiaSelect().value).toBe(created.id);
    expect(screen.queryByRole("textbox", { name: "Nombre de la materia" })).toBeNull();
  });

  it('"Nueva materia" with an empty name asks for one and creates nothing', () => {
    render(<SessionComposerCard mode="upload" />);
    fireEvent.change(materiaSelect(), { target: { value: "__nueva__" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear materia" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Escribí el nombre de la materia.");
    expect(getMaterias()).toHaveLength(1);
  });

  it("Enter in the new materia name creates it without submitting the class", () => {
    render(<SessionComposerCard mode="upload" />);
    fillTitle();
    fireEvent.change(materiaSelect(), { target: { value: "__nueva__" } });
    const name = screen.getByRole("textbox", { name: "Nombre de la materia" });
    fireEvent.change(name, { target: { value: "Óptica" } });
    fireEvent.keyDown(name, { key: "Enter" });
    expect(getMaterias().some((m) => m.name === "Óptica")).toBe(true);
    expect(push).not.toHaveBeenCalled();
  });
  it("a typed but unconfirmed new materia is created at submit and the class is filed there", async () => {
    render(<SessionComposerCard mode="upload" initialMateriaId="m1" />);
    fillTitle();
    fireEvent.change(materiaSelect(), { target: { value: "__nueva__" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Nombre de la materia" }), { target: { value: "Óptica" } });
    fireEvent.click(screen.getByText("Con IA", { exact: true }));
    const saved = await submitAndRead();
    const optica = getMaterias().find((m) => m.name === "Óptica")!;
    expect(optica).toBeTruthy();
    expect(saved.materiaId).toBe(optica.id);
    expect(saved.course).toBe("Óptica");
    expect(saved.weekId).toBeUndefined();
    expect(saved.weekPlacement).toBe("ai");
  });

  it("an open new materia panel with an empty name blocks the submit with a message", async () => {
    render(<SessionComposerCard mode="upload" initialMateriaId="m1" />);
    fillTitle();
    fireEvent.change(materiaSelect(), { target: { value: "__nueva__" } });
    fireEvent.click(screen.getByText("Con IA", { exact: true }));
    fireEvent.click(screen.getByRole("button", { name: /^(Crear sesión|Crear con IA|Creando)/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Escribí el nombre de la materia o cancelá.");
    expect(push).not.toHaveBeenCalled();
    expect(getSessions()).toHaveLength(0);
    expect(getMaterias()).toHaveLength(1);
  });

  it("the title field is 16 px and 44 px tall on phones", () => {
    render(<SessionComposerCard mode="upload" />);
    const cls = screen.getByPlaceholderText("Ej. Marketing digital — clase 3").className.split(/\s+/);
    expect(cls).toEqual(expect.arrayContaining(["h-11", "text-[16px]", "lg:h-9", "lg:text-[12px]"]));
  });
});
