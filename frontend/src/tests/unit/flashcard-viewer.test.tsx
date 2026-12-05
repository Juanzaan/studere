import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { FlashcardViewer } from "@/components/flashcard-viewer";
import { saveFlashcardAttempt, saveItemAttempt } from "@/lib/analytics-storage";
import type { Flashcard } from "@/lib/types";

vi.mock("motion", () => {
  // Animations finish at once in tests: `then` runs its callback immediately.
  const controls = () => ({
    then: (cb?: () => void) => { cb?.(); return Promise.resolve(); },
    stop: vi.fn(),
    complete: vi.fn(),
  });
  return { animate: vi.fn(() => controls()), stagger: vi.fn(() => 0) };
});

vi.mock("@/lib/analytics-storage", () => ({
  saveFlashcardAttempt: vi.fn(),
  saveItemAttempt: vi.fn(),
}));

const CARDS: Flashcard[] = [
  { question: "¿Qué es A?", answer: "A es A" },
  { question: "¿Qué es B?", answer: "B es B" },
  { question: "¿Qué es C?", answer: "C es C" },
];

describe("FlashcardViewer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders empty state when no cards", () => {
    render(<FlashcardViewer flashcards={[]} />);
    expect(screen.getByText(/No hay flashcards/i)).toBeTruthy();
  });

  it("fires completion exactly once when navigating past the last card", () => {
    const onComplete = vi.fn();
    render(<FlashcardViewer flashcards={CARDS} sessionId="s1" onReviewComplete={onComplete} />);

    // Next, Next, Next (from card 0 → 3, past the last card)
    const nextBtn = screen.getByLabelText("Siguiente");
    fireEvent.click(nextBtn);
    fireEvent.click(nextBtn);
    fireEvent.click(nextBtn);

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith(3);
    expect(saveFlashcardAttempt).toHaveBeenCalledTimes(1);
    expect(saveFlashcardAttempt).toHaveBeenCalledWith(expect.objectContaining({ sessionId: "s1", reviewed: 3 }));
    expect(screen.getByText(/Deck completo/i)).toBeTruthy();
  });

  it("does not re-fire completion after reset and re-walking the deck", () => {
    const onComplete = vi.fn();
    render(<FlashcardViewer flashcards={CARDS} sessionId="s1" onReviewComplete={onComplete} />);

    const nextBtn = screen.getByLabelText("Siguiente");
    fireEvent.click(nextBtn);
    fireEvent.click(nextBtn);
    fireEvent.click(nextBtn);
    expect(onComplete).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText("Reiniciar"));
    fireEvent.click(nextBtn);
    fireEvent.click(nextBtn);
    fireEvent.click(nextBtn);

    expect(onComplete).toHaveBeenCalledTimes(2);
    expect(saveFlashcardAttempt).toHaveBeenCalledTimes(2);
  });

  it("does not fire completion when going backward past the first card", () => {
    const onComplete = vi.fn();
    render(<FlashcardViewer flashcards={CARDS} onReviewComplete={onComplete} />);

    fireEvent.click(screen.getByLabelText("Anterior"));
    expect(onComplete).not.toHaveBeenCalled();
  });
  it("records an item attempt per graded card, wrong only for De nuevo", () => {
    render(<FlashcardViewer flashcards={CARDS} sessionId="s1" onConfidence={vi.fn()} />);
    fireEvent.click(screen.getByLabelText("Ver respuesta"));
    fireEvent.click(screen.getByText("De nuevo"));
    expect(saveItemAttempt).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: "s1", kind: "card", correct: false, itemId: expect.stringMatching(/^f_/) }),
    );
  });

  it("brings a card rated De nuevo back a few cards later", () => {
    const onConfidence = vi.fn();
    render(<FlashcardViewer flashcards={CARDS} onConfidence={onConfidence} />);

    fireEvent.click(screen.getByLabelText("Ver respuesta"));
    fireEvent.click(screen.getByText("De nuevo"));

    expect(onConfidence).toHaveBeenCalledWith(0, "again");
    // The deck grew by one: card A comes back after B and C.
    expect(screen.getByText("2 de 4")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Siguiente"));
    fireEvent.click(screen.getByLabelText("Siguiente"));
    expect(screen.getByText("4 de 4")).toBeTruthy();
    expect(screen.getByText("¿Qué es A?")).toBeTruthy();
  });

  it("does not finish the deck before a card rated Difícil on the last card", () => {
    const onComplete = vi.fn();
    render(<FlashcardViewer flashcards={CARDS} onConfidence={vi.fn()} onReviewComplete={onComplete} />);

    fireEvent.click(screen.getByLabelText("Siguiente"));
    fireEvent.click(screen.getByLabelText("Siguiente"));
    fireEvent.click(screen.getByLabelText("Ver respuesta"));
    fireEvent.click(screen.getByText("Difícil"));

    expect(onComplete).not.toHaveBeenCalled();
    expect(screen.getByText("4 de 4")).toBeTruthy();
    expect(screen.getByText("¿Qué es C?")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Siguiente"));
    expect(onComplete).toHaveBeenCalledWith(3);
  });
});
