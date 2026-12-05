import { describe, expect, it } from 'vitest';
import { formatMinutes, summarizeAnalytics } from '@/lib/analytics-summary';
import type { FlashcardAttempt, QuizAttempt, StudySession } from '@/lib/types';

const session = (id: string, course: string, terms: string[], minutes = 30) =>
  ({
    id,
    title: id,
    course,
    createdAt: '2026-12-01T12:00:00Z',
    keyConcepts: terms.map((term) => ({ term, description: '' })),
    stats: { estimatedDurationMinutes: minutes },
  }) as unknown as StudySession;
const quiz = (sessionId: string, correct: number, total = 10): QuizAttempt => ({ sessionId, timestamp: '2026-12-02T12:00:00Z', correct, total });
const cards = (sessionId: string, reviewed: number): FlashcardAttempt => ({ sessionId, timestamp: '2026-12-02T12:00:00Z', reviewed });

describe('summarizeAnalytics', () => {
  it('leaves out quizzes and reviews of classes that were deleted', () => {
    const s = summarizeAnalytics([session('a', 'Física', [])], [quiz('a', 5), quiz('gone', 10)], [cards('a', 4), cards('gone', 20)]);
    expect(s.avgQuizScore).toBe(50);
    expect(s.quizCount).toBe(1);
    expect(s.totalReviews).toBe(4);
  });

  it('shows nothing about quizzes or reviews once every class is deleted', () => {
    const s = summarizeAnalytics([], [quiz('gone', 10)], [cards('gone', 20)]);
    expect(s.quizCount).toBe(0);
    expect(s.totalReviews).toBe(0);
  });

  it('only lists concepts that come back in two or more classes, ignoring case', () => {
    const s = summarizeAnalytics(
      [session('a', 'X', ['Autovalor', 'Base']), session('b', 'X', ['autovalor', 'Núcleo']), session('c', 'X', ['Autovalor '])],
      [],
      [],
    );
    expect(s.repeatedConcepts).toEqual([{ term: 'Autovalor', count: 3 }]);
  });

  it('averages quiz results per subject, weakest first', () => {
    const s = summarizeAnalytics(
      [session('a', 'Física', []), session('b', 'Química', []), session('c', 'Física', [])],
      [quiz('a', 9), quiz('c', 7), quiz('b', 4)],
      [],
    );
    expect(s.quizByCourse).toEqual([
      { course: 'Química', score: 40, attempts: 1 },
      { course: 'Física', score: 80, attempts: 2 },
    ]);
  });

  it('ignores attempts with no questions', () => {
    const s = summarizeAnalytics([session('a', 'X', [])], [quiz('a', 0, 0), quiz('a', 10)], []);
    expect(s.avgQuizScore).toBe(100);
  });
});

describe('formatMinutes', () => {
  it('reads as hours and minutes past an hour', () => {
    expect(formatMinutes(45)).toBe('45 min');
    expect(formatMinutes(60)).toBe('1 h');
    expect(formatMinutes(369)).toBe('6 h 9 min');
  });
});
