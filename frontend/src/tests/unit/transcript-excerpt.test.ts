import { describe, it, expect } from 'vitest';
import { buildTranscriptExcerpt, linkMinuteCitations, segmentTime, timestampSeconds } from '@/lib/transcript-excerpt';
import { createStudySession } from '@/lib/study-generator';

const seg = (id: string, timestamp: string, text: string) => ({ id, speaker: '', timestamp, text });

const timed = {
  transcriptTimed: true,
  transcript: [
    seg('s1', '00:00', 'Hoy arrancamos con espacios vectoriales.'),
    seg('s2', '04:10', 'Un subespacio tiene que contener al vector nulo.'),
    seg('s3', '04:32', 'Y tiene que ser cerrado bajo la suma y el producto por escalar.'),
    seg('s4', '12:34', 'La base es un conjunto generador linealmente independiente.'),
  ],
};

describe('timestampSeconds', () => {
  it('reads mm:ss and h:mm:ss', () => {
    expect(timestampSeconds('04:10')).toBe(250);
    expect(timestampSeconds('1:02:03')).toBe(3723);
    expect(timestampSeconds('')).toBeNull();
    expect(timestampSeconds('soon')).toBeNull();
  });
});

describe('segmentTime', () => {
  it('hides times unless the session is timed', () => {
    expect(segmentTime(timed, timed.transcript[1])).toBe('04:10');
    expect(segmentTime({ transcriptTimed: false }, timed.transcript[1])).toBe('');
  });
});

describe('buildTranscriptExcerpt', () => {
  it('puts the matching lines first, keeps class order and their minutes', () => {
    // Room for the match, the line after it, and not the whole class.
    const excerpt = buildTranscriptExcerpt(timed, '¿qué es un subespacio?', 130);
    expect(excerpt.split('\n')).toEqual([
      '[04:10] Un subespacio tiene que contener al vector nulo.',
      '[04:32] Y tiene que ser cerrado bajo la suma y el producto por escalar.',
    ]);
  });

  it('sends no minutes for an untimed session', () => {
    const excerpt = buildTranscriptExcerpt({ ...timed, transcriptTimed: false }, 'subespacio');
    expect(excerpt).not.toMatch(/\[\d/);
  });
});

describe('linkMinuteCitations', () => {
  it('links minutes that are in the class and leaves made-up ones as text', () => {
    const out = linkMinuteCitations('Lo definió así [04:10], y en [59:00] nada.', timed);
    expect(out).toContain('[04:10](#t=250)');
    expect(out).toContain('[59:00] nada');
  });

  it('does nothing for an untimed session', () => {
    expect(linkMinuteCitations('[04:10]', { ...timed, transcriptTimed: false })).toBe('[04:10]');
  });
});

describe('createStudySession transcript', () => {
  it('keeps real times from transcription segments and joins short ones', () => {
    const session = createStudySession({
      title: 'Álgebra',
      course: 'Matemática',
      notes: 'x',
      segments: [
        { start: 0, text: 'Hola.' },
        { start: 5, text: 'Hoy vemos bases.' },
        { start: 65.4, text: 'Una base genera el espacio.' },
      ],
    });
    expect(session.transcriptTimed).toBe(true);
    expect(session.transcript.map((s) => s.timestamp)).toEqual(['00:00', '01:05']);
    expect(session.transcript[0].text).toBe('Hola. Hoy vemos bases.');
  });

  it('gives pasted text no times and no speakers', () => {
    const session = createStudySession({ title: 'T', course: 'C', notes: 'Primera idea. Segunda idea.' });
    expect(session.transcriptTimed).toBe(false);
    expect(session.transcript.every((s) => s.timestamp === '' && s.speaker === '')).toBe(true);
  });
});
