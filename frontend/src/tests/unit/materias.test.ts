import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  classWeek,
  createMateria,
  currentSemester,
  deleteMateria,
  isCurrentSemester,
  materiaChip,
  moveClass,
  semesterLabel,
  setWeekNoClass,
  getMateria,
  getMaterias,
  MATERIAS_UPDATED_EVENT,
  mergeMaterias,
  renameMateria,
  saveMateria,
  topicIdsWithClasses,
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
      session('a', 'Física', { materiaId: 'm1', weekId: 'w1', topicIds: ['t1'], weekPlacement: 'user', topicsPlacement: 'user' }),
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
      // Like merge: nothing placed by hand survives the move to Sin materia.
      expect(byId(id)!.weekPlacement).toBe('ai');
      expect(byId(id)!.topicsPlacement).toBe('ai');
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

  it('topicIdsWithClasses lists the topics the materia classes are tagged with', () => {
    seed([
      session('a', 'Física I', { materiaId: 'm1', topicIds: ['t1', 't2'] }),
      session('b', 'Física I', { materiaId: 'm1', topicIds: ['t2'] }),
      session('c', 'Química', { materiaId: 'm2', topicIds: ['t9'] }),
    ]);
    expect([...topicIdsWithClasses('m1')].sort()).toEqual(['t1', 't2']);
    expect(topicIdsWithClasses('m3').size).toBe(0);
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

describe('materias for the pages', () => {
  beforeEach(() => {
    resetStorageForTests();
    localStorage.clear();
  });

  it('isCurrentSemester: the semester of the date, anual of the year, verano in January and February', () => {
    const march = new Date(2027, 2, 10);
    const january = new Date(2027, 0, 20);
    const october = new Date(2027, 9, 1);
    expect(isCurrentSemester({ year: 2027, period: '1' }, march)).toBe(true);
    expect(isCurrentSemester({ year: 2027, period: '2' }, march)).toBe(false);
    expect(isCurrentSemester({ year: 2027, period: 'anual' }, october)).toBe(true);
    expect(isCurrentSemester({ year: 2026, period: 'anual' }, october)).toBe(false);
    expect(isCurrentSemester({ year: 2027, period: 'verano' }, january)).toBe(true);
    expect(isCurrentSemester({ year: 2027, period: 'verano' }, march)).toBe(false);
    expect(isCurrentSemester({ year: 2026, period: '1' }, march)).toBe(false);
  });

  it('orders anual materias of this year with the current semester', () => {
    const year = new Date().getFullYear();
    saveMateria(materia({ id: 'old', name: 'A vieja', semester: { year: year - 1, period: '1' } }));
    saveMateria(materia({ id: 'anual', name: 'Z anual', semester: { year, period: 'anual' } }));
    expect(getMaterias().map((m) => m.id)).toEqual(['anual', 'old']);
  });

  it('semesterLabel reads like the spec', () => {
    expect(semesterLabel({ year: 2027, period: '1' })).toBe('1er semestre 2027');
    expect(semesterLabel({ year: 2027, period: '2' })).toBe('2do semestre 2027');
    expect(semesterLabel({ year: 2027, period: 'anual' })).toBe('Anual 2027');
    expect(semesterLabel({ year: 2027, period: 'verano' })).toBe('Verano 2027');
  });

  it('createMateria stores a new materia, materializes a virtual one and refuses a duplicate', () => {
    // The class (2026-04-01) is in the first semester of 2026: the virtual materia's semester.
    seed([session('a', 'Física I')]);
    const semester = { year: 2026, period: '1' as const };
    const fromVirtual = createMateria('física i', semester);
    expect(fromVirtual).toEqual({ ok: true, id: 'course:fisica i' });
    expect(getCachedMaterias().map((m) => m.id)).toEqual(['course:fisica i']);
    expect(getMateria('course:fisica i')!.semester).toEqual(semester);
    expect(getMaterias()).toHaveLength(1);

    expect(createMateria('  Física I ', semester)).toEqual({ ok: false, error: 'duplicate', id: 'course:fisica i' });
    expect(createMateria('   ', semester)).toEqual({ ok: false, error: 'empty' });

    const fresh = createMateria('Química', semester);
    expect(fresh.ok && getMateria(fresh.id)!.name).toBe('Química');
  });

  it('createMateria after a rename does not reuse the renamed materia id', () => {
    const semester = { year: 2027, period: '1' as const };
    const first = createMateria('Física I', semester);
    renameMateria(first.ok ? first.id : '', 'Física General');
    const second = createMateria('Física I', semester);
    expect(second.ok).toBe(true);
    expect(second.ok && second.id).not.toBe(first.ok && first.id);
    expect(getMaterias().map((m) => m.name).sort()).toEqual(['Física General', 'Física I']);
  });

  it('moveClass places week and topics by hand', () => {
    seed([session('a', 'Física', { materiaId: 'm1', weekPlacement: 'ai', topicsPlacement: 'ai' })]);
    moveClass('a', { materiaId: 'm1', weekId: 'w2', topicIds: ['t1', 't2'] });
    const moved = byId('a')!;
    expect(moved.weekId).toBe('w2');
    expect(moved.topicIds).toEqual(['t1', 't2']);
    expect(moved.weekPlacement).toBe('user');
    expect(moved.topicsPlacement).toBe('user');
  });

  it('classWeek uses the stored week first, then the class date', () => {
    const m = materia({
      weeks: [
        { id: 'w1', index: 1, label: 'Semana 1', startDate: '2026-03-02', topicIds: [] },
        { id: 'w2', index: 2, label: 'Semana 2', startDate: '2026-03-09', topicIds: [] },
      ],
    });
    expect(classWeek(m, session('a', 'Física', { classDate: '2026-03-10' }))?.id).toBe('w2');
    expect(classWeek(m, session('a', 'Física', { classDate: '2026-03-10', weekId: 'w1' }))?.id).toBe('w1');
    expect(classWeek(m, session('a', 'Física', { classDate: '2026-03-10', weekId: 'gone' }))).toBeNull();
    expect(classWeek(m, session('a', 'Física', { classDate: '2026-02-01' }))).toBeNull();
  });

  it('setWeekNoClass toggles the override and materializes a virtual materia', () => {
    seed([session('a', 'Física')]);
    const m = getMateria('course:fisica')!;
    saveMateria({ ...m, weeks: [{ id: 'w1', index: 1, label: 'Semana 1', topicIds: [] }] });
    setWeekNoClass('course:fisica', 'w1', true);
    expect(getMateria('course:fisica')!.weeks[0].noClass).toBe(true);
    setWeekNoClass('course:fisica', 'w1', false);
    expect(getMateria('course:fisica')!.weeks[0].noClass).toBeFalsy();
  });

  it('materiaChip names the materia and the week, linking to the week', () => {
    const m = materia({
      weeks: [{ id: 'w4', index: 4, label: 'Semana 4', startDate: '2026-03-23', topicIds: [] }],
    });
    saveMateria(m);
    seed([session('a', 'Física I', { materiaId: 'm1', classDate: '2026-03-24' })]);
    expect(materiaChip(byId('a')!)).toEqual({ label: 'Física I · Semana 4', href: '/materias/m1#semana-4' });
    seed([session('b', 'Física I', { materiaId: 'm1', classDate: '2026-01-01' })]);
    expect(materiaChip(byId('b')!)).toEqual({ label: 'Física I', href: '/materias/m1' });
    seed([session('c', 'Química')]);
    expect(materiaChip(byId('c')!)).toEqual({ label: 'Química', href: '/materias/course%3Aquimica' });
    seed([session('d', '')]);
    expect(materiaChip(byId('d')!)).toBeNull();
  });

  it('createMateria: the same name in another semester is a new materia, not a duplicate', () => {
    const old = createMateria('Física I', { year: 2026, period: '2' });
    const retake = createMateria('Física I', { year: 2027, period: '1' });
    expect(old.ok && retake.ok).toBe(true);
    expect(retake.ok && retake.id).not.toBe(old.ok && old.id);
    expect(retake.ok && retake.id).toMatch(/^m_/);
    expect(getMaterias().filter((m) => m.name === 'Física I').map((m) => m.semester)).toEqual(
      expect.arrayContaining([{ year: 2026, period: '2' }, { year: 2027, period: '1' }]),
    );
    // Within one semester the name is still taken.
    expect(createMateria('física i', { year: 2027, period: '1' })).toEqual({
      ok: false,
      error: 'duplicate',
      id: retake.ok ? retake.id : '',
    });
  });

  it('createMateria does not adopt an old virtual materia: its classes stay with it', () => {
    seed([
      session('a', 'Física I', { createdAt: '2026-09-10T15:00:00.000Z', classDate: '2026-09-10' }),
      session('b', 'Física I', { createdAt: '2026-10-10T15:00:00.000Z', classDate: '2026-10-10' }),
    ]);
    expect(getMateria('course:fisica i')!.semester).toEqual({ year: 2026, period: '2' });
    const created = createMateria('Física I', { year: 2027, period: '1' });
    expect(created.ok && created.id).toMatch(/^m_/);
    expect(getCachedMaterias().map((m) => m.id)).toEqual([created.ok ? created.id : '']);
    // The old classes and their virtual materia are untouched.
    expect(byId('a')!.materiaId).toBe('course:fisica i');
    expect(byId('b')!.materiaId).toBe('course:fisica i');
    expect(getMateria('course:fisica i')!.semester).toEqual({ year: 2026, period: '2' });
  });

  it('a later free-text class lands in the materia of its own semester', () => {
    seed([session('old', 'Física I', { createdAt: '2026-09-10T15:00:00.000Z', classDate: '2026-09-10' })]);
    // Last year's materia, stored under the id derived from its name, then renamed.
    const old = createMateria('Física I', { year: 2026, period: '2' });
    expect(old).toEqual({ ok: true, id: 'course:fisica i' });
    renameMateria('course:fisica i', 'Física General');
    const retake = createMateria('Física I', { year: 2027, period: '1' });
    const retakeId = retake.ok ? retake.id : '';

    // Classes entered later with only the subject text (no materiaId).
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    raw.push(session('new', 'Física I', { createdAt: '2027-04-10T15:00:00.000Z', classDate: '2027-04-10' }));
    raw.push(session('other', 'Física I', { createdAt: '2028-04-10T15:00:00.000Z', classDate: '2028-04-10' }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(raw));

    expect(byId('new')!.materiaId).toBe(retakeId);
    // No "Física I" in its semester: not the renamed one either.
    expect(byId('other')!.materiaId).not.toBe('course:fisica i');
    expect(byId('other')!.materiaId).not.toBe(retakeId);
    // The class that was in the old materia when it was renamed stays there.
    expect(byId('old')!.materiaId).toBe('course:fisica i');
  });

  it('a newer materia with the same name takes the free-text classes of its semester only', () => {
    seed([
      session('a', 'Física I', { createdAt: '2026-09-10T15:00:00.000Z', classDate: '2026-09-10' }),
      session('b', 'Física I', { createdAt: '2027-04-10T15:00:00.000Z', classDate: '2027-04-10' }),
    ]);
    const old = createMateria('Física I', { year: 2026, period: '2' });
    const retake = createMateria('Física I', { year: 2027, period: '1' });
    expect(byId('a')!.materiaId).toBe(old.ok ? old.id : '');
    expect(byId('b')!.materiaId).toBe(retake.ok ? retake.id : '');
  });

  it('storing a virtual materia keeps every class it showed, whatever their semester', () => {
    seed([
      session('a', 'Física I', { createdAt: '2026-04-10T15:00:00.000Z', classDate: '2026-04-10' }),
      session('b', 'Física I', { createdAt: '2026-09-10T15:00:00.000Z', classDate: '2026-09-10' }),
    ]);
    const virtual = getMateria('course:fisica i')!;
    saveMateria({ ...virtual, weeks: [{ id: 'w1', index: 1, label: 'Semana 1', topicIds: [] }] });
    expect(byId('a')!.materiaId).toBe('course:fisica i');
    expect(byId('b')!.materiaId).toBe('course:fisica i');
  });
});
