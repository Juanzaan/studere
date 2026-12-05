import { describe, expect, it } from 'vitest';
import { PROGRAMME_PROMPT, validateProgramme } from '@/lib/server/programme';

const week = (index: number, extra: Record<string, unknown> = {}) => ({
  index,
  label: `Semana ${index}`,
  topics: [{ title: `Tema ${index}` }],
  ...extra,
});

describe('validateProgramme', () => {
  it('accepts a programme with units and no dates', () => {
    const draft = validateProgramme({
      weeks: [
        { index: 1, label: 'Unidad 1: Cinemática', topics: [{ title: 'MRU', unit: 'Unidad 1' }, { title: 'MRUV', unit: 'Unidad 1' }] },
        { index: 2, label: 'Unidad 2: Dinámica', topics: [{ title: 'Leyes de Newton', unit: 'Unidad 2' }] },
      ],
      topicsWithoutWeek: [{ title: 'Repaso general' }],
      bibliography: [{ raw: 'Resnick, Física, Vol. 1, 2004', author: 'Resnick', title: 'Física', year: '2004' }],
    });
    expect(draft).not.toBeNull();
    expect(draft!.weeks).toHaveLength(2);
    expect(draft!.weeks[0]).toEqual({
      index: 1,
      label: 'Unidad 1: Cinemática',
      topics: [{ title: 'MRU', unit: 'Unidad 1' }, { title: 'MRUV', unit: 'Unidad 1' }],
    });
    expect(draft!.weeks[0]).not.toHaveProperty('startDate');
    expect(draft!.topicsWithoutWeek).toEqual([{ title: 'Repaso general' }]);
    expect(draft!.bibliography[0]).toEqual({ raw: 'Resnick, Física, Vol. 1, 2004', author: 'Resnick', title: 'Física', year: '2004' });
  });

  it('caps weeks, topics per week, bibliography and string length', () => {
    const draft = validateProgramme({
      weeks: Array.from({ length: 40 }, (_, i) =>
        week(i + 1, { topics: Array.from({ length: 20 }, (_, j) => ({ title: `T${j}` })) }),
      ),
      topicsWithoutWeek: [{ title: 'x'.repeat(500) }],
      bibliography: Array.from({ length: 80 }, (_, i) => ({ raw: `Libro ${i}` })),
    })!;
    expect(draft.weeks).toHaveLength(30);
    expect(draft.weeks.every((w) => w.topics.length === 12)).toBe(true);
    expect(draft.bibliography).toHaveLength(60);
    expect(draft.topicsWithoutWeek[0].title).toHaveLength(200);
  });

  it('keeps week indexes strictly increasing', () => {
    const draft = validateProgramme({ weeks: [week(1), week(3), week(2), week(3), week(4)] })!;
    expect(draft.weeks.map((w) => w.index)).toEqual([1, 3, 4]);
  });

  it('numbers weeks without an index after the previous one', () => {
    const draft = validateProgramme({ weeks: [week(2), { label: 'Repaso', topics: [] }] })!;
    expect(draft.weeks.map((w) => w.index)).toEqual([2, 3]);
  });

  it('drops dates that do not parse as YYYY-MM-DD and keeps the week', () => {
    const draft = validateProgramme({
      weeks: [
        week(1, { startDate: '2027-03-08' }),
        week(2, { startDate: '15/03/2027' }),
        week(3, { startDate: '2027-02-30' }),
        week(4, { startDate: 20270329 }),
      ],
    })!;
    expect(draft.weeks.map((w) => w.startDate)).toEqual(['2027-03-08', undefined, undefined, undefined]);
    expect(draft.weeks).toHaveLength(4);
  });

  it('drops topics and books without text and fills a missing raw reference', () => {
    const draft = validateProgramme({
      weeks: [week(1, { topics: [{ title: '  ' }, { title: 'Vectores', unit: '' }, 'Matrices', null] })],
      bibliography: [{ raw: '' }, { author: 'Apostol', title: 'Calculus', year: 1967 }, 'Spivak, Calculus'],
    })!;
    expect(draft.weeks[0].topics).toEqual([{ title: 'Vectores' }, { title: 'Matrices' }]);
    expect(draft.bibliography).toEqual([
      { raw: 'Apostol, Calculus, 1967', author: 'Apostol', title: 'Calculus', year: '1967' },
      { raw: 'Spivak, Calculus' },
    ]);
  });

  it('gives a week without a label its number', () => {
    const draft = validateProgramme({ weeks: [{ index: 5, topics: [{ title: 'Ondas' }] }] })!;
    expect(draft.weeks[0].label).toBe('Semana 5');
  });

  it('returns null when nothing usable came back', () => {
    expect(validateProgramme(null)).toBeNull();
    expect(validateProgramme('texto')).toBeNull();
    expect(validateProgramme([])).toBeNull();
    expect(validateProgramme({ weeks: 'no', bibliography: {} })).toBeNull();
    expect(validateProgramme({ weeks: [], topicsWithoutWeek: [], bibliography: [] })).toBeNull();
  });
});

describe('PROGRAMME_PROMPT', () => {
  it('asks for JSON in English with Spanish values', () => {
    expect(PROGRAMME_PROMPT).toMatch(/JSON/);
    expect(PROGRAMME_PROMPT).toMatch(/Spanish/);
    expect(PROGRAMME_PROMPT).toMatch(/topicsWithoutWeek/);
    expect(PROGRAMME_PROMPT).toMatch(/YYYY-MM-DD/);
  });
});
