import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { QuizViewer } from "@/components/quiz-viewer";
import type { QuizItem } from "@/lib/types";

vi.mock("@/lib/analytics-storage", () => ({ saveQuizAttempt: vi.fn() }));
vi.mock("@/components/lazy-md", () => ({ default: ({ children }: { children: string }) => <span>{children}</span> }));

const QUIZ: QuizItem[] = [
  { question: "Capital de Uruguay", options: ["Salto", "Montevideo", "Rivera"], correct: 1, explanation: "" },
  { question: "Río de la frontera oeste", options: ["Uruguay", "Negro", "Santa Lucía"], correct: 0, explanation: "" },
];

function answer(question: string, option: string) {
  const card = screen.getByText(new RegExp(question)).parentElement!;
  fireEvent.click(within(card).getByText(option));
}

describe("QuizViewer", () => {
  it("scores by the option chosen, whatever order it is shown in", () => {
    const onComplete = vi.fn();
    render(<QuizViewer quiz={QUIZ} sessionId="s1" onQuizComplete={onComplete} />);
    answer("Capital", "Montevideo");
    answer("Río", "Negro");
    expect(onComplete).toHaveBeenCalledWith(1, 2);
  });

  it("reshuffles on retry and still checks the right answer", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    const onComplete = vi.fn();
    render(<QuizViewer quiz={QUIZ} sessionId="s1" onQuizComplete={onComplete} />);
    answer("Capital", "Salto");
    fireEvent.click(screen.getByText(/Reiniciar y mezclar/));

    // With Math.random() = 0 the shuffle rotates the order: the questions swap.
    const numbers = screen.getAllByText(/^\d\. /).map((n) => n.textContent);
    expect(numbers[0]).toMatch(/Río/);
    answer("Capital", "Montevideo");
    answer("Río", "Uruguay");
    expect(onComplete).toHaveBeenLastCalledWith(2, 2);
    random.mockRestore();
  });
});
