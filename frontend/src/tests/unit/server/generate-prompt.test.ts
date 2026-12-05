import { describe, expect, it } from 'vitest';
import { fillPrompt } from '@/lib/server/generate';

describe('fillPrompt', () => {
  it('keeps LaTeX and $ patterns from the model intact', () => {
    const summary = "Integral: $$\\int f$$ y también $& y $'";
    expect(fillPrompt('Resumen: {summary}', { summary })).toBe(`Resumen: ${summary}`);
  });

  it('does not expand a placeholder that appears inside a value', () => {
    const out = fillPrompt('A: {summary} B: {transcriptExcerpt}', {
      summary: 'dice {transcriptExcerpt}',
      transcriptExcerpt: 'TRANSCRIPCIÓN',
    });
    expect(out).toBe('A: dice {transcriptExcerpt} B: TRANSCRIPCIÓN');
  });

  it('leaves JSON braces and unknown placeholders alone', () => {
    expect(fillPrompt('{"term": "x"} {other}', {})).toBe('{"term": "x"} {other}');
  });
});
