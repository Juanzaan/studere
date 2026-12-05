import { describe, it, expect, beforeEach } from 'vitest';
import { saveItemAttempt, getItemAttempts, saveQuizAttempt, getQuizAttempts, saveFlashcardAttempt, getFlashcardAttempts, mergeAttemptRecords } from '@/lib/analytics-storage';
import type { ItemAttempt } from '@/lib/types';

function attempt(sessionId: string, n: number): ItemAttempt {
  return { sessionId, itemId: `q_${n}`, kind: 'quiz', correct: n % 2 === 0, at: new Date(n).toISOString() };
}

describe('item attempts', () => {
  beforeEach(() => localStorage.clear());

  it('saves an attempt and reads it back by session', () => {
    saveItemAttempt({ ...attempt('s1', 1), confidence: 'sure' });
    saveItemAttempt(attempt('s2', 2));
    const got = getItemAttempts('s1');
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ sessionId: 's1', itemId: 'q_1', confidence: 'sure' });
    expect(getItemAttempts()).toHaveLength(2);
  });

  it('has no 200 cap', () => {
    for (let i = 0; i < 250; i++) saveItemAttempt(attempt('s1', i));
    expect(getItemAttempts('s1')).toHaveLength(250);
  });

  it('returns an empty list for corrupt storage', () => {
    localStorage.setItem('studere.item-attempts.v1', '{nope');
    expect(getItemAttempts()).toEqual([]);
  });
});

describe('attempt history in localStorage fallback mode', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the newest 200 quiz and flashcard attempts', () => {
    for (let i = 0; i < 230; i++) {
      saveQuizAttempt({ sessionId: 's', timestamp: new Date(i).toISOString(), correct: i, total: 300 });
      saveFlashcardAttempt({ sessionId: 's', timestamp: new Date(i).toISOString(), reviewed: i });
    }
    const quiz = getQuizAttempts();
    expect(quiz).toHaveLength(200);
    expect(quiz[0].correct).toBe(30);
    expect(quiz.at(-1)!.correct).toBe(229);
    expect(getFlashcardAttempts()).toHaveLength(200);
  });

  it('keeps the newest 2000 item attempts', () => {
    const list = Array.from({ length: 2000 }, (_, i) => attempt('s1', i));
    localStorage.setItem('studere.item-attempts.v1', JSON.stringify(list));
    saveItemAttempt(attempt('s1', 2000));
    const items = getItemAttempts();
    expect(items).toHaveLength(2000);
    expect(items[0].itemId).toBe('q_1');
    expect(items.at(-1)!.itemId).toBe('q_2000');
  });

  it('a backup merge respects the cap too', () => {
    const records = Array.from({ length: 250 }, (_, i) => ({
      id: `quiz:x${i}`, type: 'quiz' as const, seq: i,
      attempt: { sessionId: 's', timestamp: new Date(i).toISOString(), correct: i, total: 300 },
    }));
    mergeAttemptRecords(records);
    const quiz = getQuizAttempts();
    expect(quiz).toHaveLength(200);
    expect(quiz.at(-1)!.correct).toBe(249);
  });

  it('never trims a longer list already stored: it only stops it from growing', () => {
    const old = Array.from({ length: 300 }, (_, i) => ({ sessionId: 's', timestamp: new Date(i).toISOString(), correct: i, total: 300 }));
    localStorage.setItem('studere.quiz-attempts.v1', JSON.stringify(old));
    saveQuizAttempt({ sessionId: 's', timestamp: new Date(300).toISOString(), correct: 300, total: 300 });
    const quiz = getQuizAttempts();
    expect(quiz).toHaveLength(300);
    expect(quiz.at(-1)!.correct).toBe(300);
    expect(quiz[0].correct).toBe(1);
  });

  it('a backup merge reports how many attempts it actually kept', () => {
    const records = Array.from({ length: 250 }, (_, i) => ({
      id: `quiz:y${i}`, type: 'quiz' as const, seq: i,
      attempt: { sessionId: 's', timestamp: new Date(i).toISOString(), correct: i, total: 300 },
    }));
    expect(mergeAttemptRecords(records)).toBe(200);
  });
});
