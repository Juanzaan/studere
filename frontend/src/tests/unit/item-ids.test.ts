import { describe, it, expect } from 'vitest';
import { itemId } from '@/lib/item-ids';

describe('itemId', () => {
  it('ignores case, accents, punctuation and surrounding whitespace', () => {
    expect(itemId('quiz', '¿Qué es V?')).toBe(itemId('quiz', '  ¿qué es v? '));
  });

  it('differs per kind for the same text', () => {
    expect(itemId('quiz', '¿Qué es V?')).not.toBe(itemId('card', '¿Qué es V?'));
  });

  it('differs for different text and has a kind prefix plus 8 hex chars', () => {
    expect(itemId('quiz', 'a')).not.toBe(itemId('quiz', 'b'));
    expect(itemId('quiz', 'hola')).toMatch(/^q_[0-9a-f]{8}$/);
    expect(itemId('card', 'hola')).toMatch(/^f_[0-9a-f]{8}$/);
    expect(itemId('concept', 'hola')).toMatch(/^c_[0-9a-f]{8}$/);
  });

  it('keeps text with no Latin letters or digits distinct', () => {
    expect(itemId('quiz', 'Что такое ген?')).not.toBe(itemId('quiz', 'Что такое клетка?'));
    expect(itemId('quiz', 'Что такое ген?')).toBe(itemId('quiz', '  что   ТАКОЕ  ген? '));
    expect(itemId('quiz', 'Что такое ген?')).not.toBe('q_811c9dc5');
    expect(itemId('card', '日本語')).not.toBe(itemId('card', '中文'));
  });
});
