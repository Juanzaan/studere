import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  currentSemester,
  deleteMateria,
  getMateria,
  getMaterias,
  MATERIAS_UPDATED_EVENT,
  mergeMaterias,
  renameMateria,
  saveMateria,
  topicStatus,
  virtualMateriaId,
  weekForDate,
} from '@/lib/materias';
import type { Materia } from '@/lib/materia-types';
import { getCachedMaterias, getSessions, MATERIAS_UPDATED_EVENT as STORAGE_MATERIAS_EVENT, STORAGE_KEY } from '@/lib/storage';
import { resetStorageForTests } from '@/lib/storage-cache';
import type { StudySession } from '@/lib/types';

function session(id: string, course: string, extra: Partial<StudySession> = {}): StudySession {
  return {
    id,
    title: `Clase ${id}`,
    course,
    createdAt: '2026-04-01T15:00:00.000Z',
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

function seed(sessions: StudySession[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

function materia(overrides: Partial<Materia> = {}): Materia {
  return {
    id: 'm1',
    name: 'Física I',
    semester: { year: 2026, period: '1' },
    createdAt: '2026-03-01T12:00:00.000Z',
    updatedAt: '2026-03-01T12:00:00.000Z',
    topics: [],
    weeks: [],
    bibliography: [],
    ...overrides,
  };
}

const byId = (id: string) => getSessions().find((s) => s.id === id);

describe('materias', () => {
  beforeEach(() => {
    resetStorageForTests();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
  });

  it('uses the storage event name', () => {
    expect(MATERIAS_UPDATED_EVENT).toBe('studere:materias-updated');
    expect(MATERIAS_UPDATED_EVENT).toBe(STORAGE_MATERIAS_EVENT);
  });

  it('virtualMateriaId folds case, accents and spaces; empty means Sin materia', () => {
    expect(virtualMateriaId('Álgebra Lineal')).toBe('course:algebra lineal');
    expect(virtualMateriaId(' algebra  LINEAL ')).toBe('course:algebra lineal');
    expect(virtualMateriaId('')).toBe('');
    expect(virtualMateriaId('   ')).toBe('');
  });

  it('lists one virtual materia per distinct subject and none for Sin materia', () => {
    seed([
      session('a', 'Álgebra Lineal', { createdAt: '2026-03-10T15:00:00.000Z' }),
      session('b', 'algebra lineal', { createdAt: '2026-03-20T15:00:00.000Z' }),
      session('c', 'Física', { createdAt: '2025-09-02T15:00:00.000Z' }),
      session('d', ''),
    ]);
    const list = getMaterias();
    expect(list.map((m) => m.id).sort()).toEqual(['course:algebra lineal', 'course:fisica']);
    const algebra = getMateria('course:algebra lineal')!;
    // Name and semester come from the oldest class.
    expect(algebra.name).toBe('Álgebra Lineal');
    expect(algebra.semester).toEqual({ year: 2026, period: '1' });
    expect(algebra.weeks).toEqual([]);
    expect(getMateria('course:fisica')!.semester).toEqual({ year: 2025, period: '2' });
    expect(getMateria('')).toBeNull();
  });

  it('stored materias come first for the current semester, then by name; deleted ones are hidden', () => {
    const current = currentSemester();
    seed([session('a', 'Biología', { createdAt: new Date().toISOString() })]);
    saveMateria(materia({ id: 'm-old', name: 'Álgebra', semester: { year: 2020, period: '2' } }));
    saveMateria(materia({ id: 'm-zoo', name: 'Zoología', semester: current }));
    saveMateria(materia({ id: 'm-gone', name: 'Borrada', semester: current, deletedAt: '2026-01-01T00:00:00.000Z' }));
    expect(getMaterias().map((m) => m.name)).toEqual(['Biología', 'Zoología', 'Álgebra']);
  });

  it('a stored materia replaces the virtual one with the same id', () => {
    seed([session('a', 'Física')]);
    const virtual = getMateria('course:fisica')!;
    saveMateria({ ...virtual, weeks: [{ id: 'w1', index: 1, label: 'Semana 1', topicIds: [] }] });
    expect(getMaterias()).toHaveLength(1);
    expect(getMateria('course:fisica')!.weeks).toHaveLength(1);
    expect(getCachedMaterias()).toHaveLength(1);
  });

  it('normalizes a stored materia on read', () => {
    localStorage.setItem('studere.materias.v1', JSON.stringify([{ id: 'raw', name: 'Química' }]));
    const m = getMateria('raw')!;
    expect(m.topics).toEqual([]);
    expect(m.weeks).toEqual([]);
    expect(m.bibliography).toEqual([]);
    expect(m.semester.period).toMatch(/^(1|2|anual|verano)$/);
  });

  it('renameMateria patches course on its classes and keeps them in the materia', () => {
    seed([session('a', 'Fisica'), session('b', 'fisica'), session('c', 'Química')]);
    renameMateria('course:fisica', 'Física I');
    expect(byId('a')!.course).toBe('Física I');
    expect(byId('b')!.course).toBe('Física I');
    expect(byId('a')!.materiaId).toBe('course:fisica');
    expect(byId('c')!.course).toBe('Química');
    expect(getMateria('course:fisica')!.name).toBe('Física I');
    expect(getMaterias()).toHaveLength(2);
  });

  it('deleteMateria without deleteClasses keeps every class, in Sin materia', () => {
    seed([
      session('a', 'Física', { materiaId: 'm1', weekId: 'w1', topicIds: ['t1'] }),
      session('b', 'Física', { materiaId: 'm1' }),
      session('c', 'Química'),
    ]);
    saveMateria(materia());
    deleteMateria('m1', { deleteClasses: false });
    expect(getSessions()).toHaveLength(3);
    for (const id of ['a', 'b']) {
      expect(byId(id)!.materiaId).toBe('');
      expect(byId(id)!.course).toBe('');
      expect(byId(id)!.weekId).toBeUndefined();
      expect(byId(id)!.topicIds).toBeUndefined();
    }
    expect(getMateria('m1')).toBeNull();
    expect(getMaterias().map((m) => m.id)).toEqual(['course:quimica']);
  });

  it('deleteMateria with deleteClasses removes its classes and nothing else', () => {
    seed([session('a', 'Física'), session('b', 'física'), session('c', 'Química')]);
    deleteMateria('course:fisica', { deleteClasses: true });
    expect(getSessions().map((s) => s.id)).toEqual(['c']);
    expect(getMaterias().map((m) => m.id)).toEqual(['course:quimica']);
  });

  it('mergeMaterias moves classes, clears week and topics and resets placements', () => {
    seed([
      session('a', 'Fisica', { weekId: 'w9', topicIds: ['t9'], weekPlacement: 'user', topicsPlacement: 'user' }),
      session('b', 'Física I', { materiaId: 'm1', weekId: 'w1', topicIds: ['t1'] }),
    ]);
    saveMateria(materia());
    saveMateria(materia({ id: 'src', name: 'Fisica (vieja)' }));
    seed([...JSON.parse(localStorage.getItem(STORAGE_KEY)!), session('c', 'x', { materiaId: 'src' })]);
    mergeMaterias('course:fisica', 'm1');
    mergeMaterias('src', 'm1');
    const a = byId('a')!;
    expect(a.materiaId).toBe('m1');
    expect(a.course).toBe('Física I');
    expect(a.weekId).toBeUndefined();
    expect(a.topicIds).toBeUndefined();
    expect(a.weekPlacement).toBe('ai');
    expect(a.topicsPlacement).toBe('ai');
    expect(byId('c')!.materiaId).toBe('m1');
    // The target's own classes keep their place.
    expect(byId('b')!.weekId).toBe('w1');
    expect(getSessions()).toHaveLength(3);
    expect(getMaterias().map((m) => m.id)).toEqual(['m1']);
    expect(getMateria('src')).toBeNull();
  });

  it('weekForDate picks the last week started by the date, null when undated', () => {
    const m = materia({
      weeks: [
        { id: 'w1', index: 1, label: 'Semana 1', startDate: '2026-03-02', topicIds: [] },
        { id: 'w2', index: 2, label: 'Semana 2', startDate: '2026-03-09', topicIds: [] },
        { id: 'w3', index: 3, label: 'Semana 3', startDate: '2026-03-23', topicIds: [] },
      ],
    });
    expect(weekForDate(m, '2026-03-12')?.id).toBe('w2');
    expect(weekForDate(m, '2026-03-09')?.id).toBe('w2');
    expect(weekForDate(m, '2026-04-30')?.id).toBe('w3');
    expect(weekForDate(m, '2026-02-01')).toBeNull();
    expect(weekForDate(materia({ weeks: [{ id: 'u', index: 1, label: 'Unidad 1', topicIds: [] }] }), '2026-03-12')).toBeNull();
  });

  it('currentSemester: January to July is the first, August to December the second', () => {
    expect(currentSemester(new Date(2027, 0, 15))).toEqual({ year: 2027, period: '1' });
    expect(currentSemester(new Date(2027, 6, 31))).toEqual({ year: 2027, period: '1' });
    expect(currentSemester(new Date(2027, 7, 1))).toEqual({ year: 2027, period: '2' });
    expect(currentSemester(new Date(2027, 11, 31))).toEqual({ year: 2027, period: '2' });
  });

  it('topicStatus covers visto, sin-clase, proximo, the noClass override and undated weeks', () => {
    const m = materia({
      topics: [
        { id: 't1', title: 'Cinemática', order: 1 },
        { id: 't2', title: 'Dinámica', order: 2 },
        { id: 't3', title: 'Trabajo', order: 3 },
        { id: 't4', title: 'Energía', order: 4 },
        { id: 't5', title: 'Momento', order: 5 },
        { id: 't6', title: 'Fuera de calendario', order: 6 },
      ],
      weeks: [
        { id: 'w1', index: 1, label: 'Semana 1', startDate: '2026-03-02', topicIds: ['t1'] },
        { id: 'w2', index: 2, label: 'Semana 2', startDate: '2026-03-09', topicIds: ['t2'] },
        { id: 'w3', index: 3, label: 'Semana 3', startDate: '2026-03-16', topicIds: ['t3'], noClass: true },
        { id: 'w4', index: 4, label: 'Semana 4', startDate: '2026-03-23', topicIds: ['t4'] },
        { id: 'w5', index: 5, label: 'Semana 5', startDate: '2026-04-13', topicIds: ['t5'] },
        { id: 'w6', index: 6, label: 'Unidad extra', topicIds: ['t6'] },
      ],
    });
    const sessions = [
      session('a', 'Física I', { materiaId: 'm1', weekId: 'w1', topicIds: ['t1'] }),
      session('other', 'Otra', { materiaId: 'm2', topicIds: ['t2'] }),
    ];
    expect(topicStatus(m, sessions, '2026-04-01')).toEqual({
      t1: 'visto',
      t2: 'sin-clase',
      t3: 'pendiente',
      t4: 'proximo',
      t5: 'proximo',
      t6: 'pendiente',
    });
  });

  it('topicStatus on an undated programme shows only visto or pendiente', () => {
    const m = materia({
      topics: [
        { id: 't1', title: 'A', order: 1 },
        { id: 't2', title: 'B', order: 2 },
        { id: 't3', title: 'C', order: 3 },
      ],
      weeks: [{ id: 'u1', index: 1, label: 'Unidad 1', topicIds: ['t1', 't2'] }],
    });
    const sessions = [session('a', 'Física I', { materiaId: 'm1', topicIds: ['t2'] })];
    expect(topicStatus(m, sessions, '2026-12-05')).toEqual({ t1: 'pendiente', t2: 'visto', t3: 'pendiente' });
  });
});
