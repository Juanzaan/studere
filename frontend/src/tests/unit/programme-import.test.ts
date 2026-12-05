import { beforeEach, describe, expect, it } from 'vitest';
import { classWeek, getMateria, programmeToMateria, replaceProgramme, saveMateria } from '@/lib/materias';
import type { Materia, ProgrammeDraft } from '@/lib/materia-types';
import { getSessions, STORAGE_KEY } from '@/lib/storage';
import { resetStorageForTests } from '@/lib/storage-cache';
import type { StudySession } from '@/lib/types';

function session(id: string, extra: Partial<StudySession> = {}): StudySession {
  return {
    id,
    title: `Clase ${id}`,
    course: 'Física I',
    materiaId: 'm1',
    createdAt: '2027-03-10T15:00:00.000Z',
    classDate: '2027-03-10',
    starred: false,
    sourceFileName: 'clase.m4a',
    sourceFileType: 'audio/mp4',
    sourceKind: 'audio',
    templateId: 'class-summary',
    transcript: [],
    summary: 'Resumen',
    keyConcepts: [],
    flashcards: [],
    quiz: [],
    actionItems: [],
    mindMap: { id: 'root', label: id, children: [] },
    bookmarks: [],
    comments: [],
    insights: [],
    chatHistory: [],
    stats: { wordCount: 1, segmentCount: 0, estimatedDurationMinutes: 1 },
    studyMetrics: { completionRate: 0, quizAccuracy: 0, reviewCount: 0 },
    ...extra,
  };
}

const EMPTY: Materia = {
  id: 'm1',
  name: 'Física I',
  semester: { year: 2027, period: '1' },
  createdAt: '2027-03-01T12:00:00.000Z',
  updatedAt: '2027-03-01T12:00:00.000Z',
  topics: [],
  weeks: [],
  bibliography: [],
};

const OLD: Materia = {
  ...EMPTY,
  topics: [
    { id: 't1', title: 'Cinemática', order: 0 },
    { id: 't2', title: 'Dinámica', order: 1 },
    { id: 't3', title: 'Energía', order: 2 },
  ],
  weeks: [
    { id: 'w1', index: 1, label: 'Semana 1', startDate: '2027-03-08', topicIds: ['t1'] },
    { id: 'w2', index: 2, label: 'Semana 2', startDate: '2027-03-15', topicIds: ['t2'] },
    { id: 'w3', index: 3, label: 'Semana 3', startDate: '2027-03-22', topicIds: ['t3'] },
  ],
};

const DRAFT: ProgrammeDraft = {
  weeks: [
    { index: 1, label: 'Unidad 1', startDate: '2027-03-08', topics: [{ title: 'cinematica', unit: 'Unidad 1' }, { title: 'Vectores' }] },
    { index: 2, label: 'Semana 2', topics: [{ title: 'Leyes de Newton' }] },
  ],
  topicsWithoutWeek: [{ title: 'Repaso' }],
  bibliography: [{ raw: 'Resnick, Física, 2004', author: 'Resnick', title: 'Física', year: '2004' }],
};

const byId = (id: string) => getSessions().find((s) => s.id === id)!;

describe('programmeToMateria', () => {
  it('assigns ids and order to a draft on an empty materia', () => {
    const m = programmeToMateria(DRAFT, EMPTY);
    expect(m.id).toBe('m1');
    expect(m.name).toBe('Física I');
    expect(m.weeks.map((w) => [w.index, w.label, w.startDate])).toEqual([
      [1, 'Unidad 1', '2027-03-08'],
      [2, 'Semana 2', undefined],
    ]);
    expect(m.topics.map((t) => [t.title, t.order, t.unit])).toEqual([
      ['cinematica', 0, 'Unidad 1'],
      ['Vectores', 1, undefined],
      ['Leyes de Newton', 2, undefined],
      ['Repaso', 3, undefined],
    ]);
    const ids = [...m.weeks.map((w) => w.id), ...m.topics.map((t) => t.id), ...m.bibliography.map((b) => b.id)];
    expect(new Set(ids).size).toBe(ids.length);
    expect(m.weeks[0].topicIds).toEqual([m.topics[0].id, m.topics[1].id]);
    expect(m.weeks[1].topicIds).toEqual([m.topics[2].id]);
    expect(m.bibliography[0]).toMatchObject({ raw: 'Resnick, Física, 2004', author: 'Resnick', title: 'Física', year: '2004' });
  });

  it('keeps the ids of weeks with the same number and topics with the same title', () => {
    const m = programmeToMateria(DRAFT, OLD);
    expect(m.weeks.map((w) => w.id)).toEqual(['w1', 'w2']);
    expect(m.topics[0].id).toBe('t1');
    expect(m.topics.map((t) => t.id)).not.toContain('t2');
  });
});

describe('replaceProgramme', () => {
  beforeEach(() => {
    resetStorageForTests();
    localStorage.clear();
  });

  function seed(sessions: StudySession[]) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    saveMateria(OLD);
  }

  it('stores the programme with its source', () => {
    seed([]);
    const source = { fileName: 'programa.pdf', kind: 'pdf' as const, importedAt: '2027-03-12T10:00:00.000Z' };
    replaceProgramme({ ...programmeToMateria(DRAFT, OLD), programmeSource: source });
    const stored = getMateria('m1')!;
    expect(stored.weeks).toHaveLength(2);
    expect(stored.programmeSource).toEqual(source);
  });

  it('keeps classes in weeks that still exist, and only the topics that still exist', () => {
    seed([session('a', { weekId: 'w1', topicIds: ['t1', 't2'], weekPlacement: 'ai', topicsPlacement: 'ai' })]);
    replaceProgramme(programmeToMateria(DRAFT, OLD));
    expect(byId('a')).toMatchObject({ weekId: 'w1', topicIds: ['t1'], weekPlacement: 'ai', topicsPlacement: 'ai' });
  });

  it('clears week and topics of an AI placement whose week is gone', () => {
    seed([session('b', { weekId: 'w3', topicIds: ['t3'], weekPlacement: 'ai', topicsPlacement: 'ai' })]);
    replaceProgramme(programmeToMateria(DRAFT, OLD));
    const b = byId('b');
    expect(b.weekId).toBeUndefined();
    expect(b.topicIds).toBeUndefined();
    expect(b).toMatchObject({ weekPlacement: 'ai', topicsPlacement: 'ai' });
  });

  it('leaves a user placement whose week is gone outside the programme, still "user"', () => {
    seed([
      session('c', { weekId: 'w3', topicIds: ['t1', 't3'], weekPlacement: 'user', topicsPlacement: 'user', classDate: '2027-03-09' }),
      session('e', { weekId: 'w3', topicIds: ['t3'], weekPlacement: 'user', topicsPlacement: 'ai' }),
    ]);
    replaceProgramme(programmeToMateria(DRAFT, OLD));
    const c = byId('c');
    expect(c.weekId).toBeUndefined();
    expect(c).toMatchObject({ weekPlacement: 'user', topicsPlacement: 'user', topicIds: ['t1'] });
    // Fuera de programa: not placed by its date in the dated week 1.
    expect(classWeek(getMateria('m1')!, c)).toBeNull();
    const e = byId('e');
    expect(e.weekId).toBeUndefined();
    expect(e.topicIds).toBeUndefined();
    expect(e).toMatchObject({ weekPlacement: 'user', topicsPlacement: 'ai' });
  });

  it('does not touch classes placed by date or of other materias', () => {
    seed([
      session('d', { classDate: '2027-03-16' }),
      session('x', { materiaId: 'm2', weekId: 'w3', topicIds: ['t3'], weekPlacement: 'ai' }),
    ]);
    const before = byId('d');
    replaceProgramme(programmeToMateria(DRAFT, OLD));
    expect(byId('d')).toEqual(before);
    expect(byId('x')).toMatchObject({ weekId: 'w3', topicIds: ['t3'] });
    // Still placed by its date: week 1 is the last dated week of the new programme.
    expect(classWeek(getMateria('m1')!, byId('d'))?.id).toBe('w1');
  });
});
