import { describe, it, expect, beforeEach } from 'vitest';
import { saveItemAttempt, getItemAttempts } from '@/lib/analytics-storage';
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
