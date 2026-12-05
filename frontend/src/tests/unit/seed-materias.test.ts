import { beforeEach, describe, expect, it } from 'vitest';
import { seedMockData } from '@/lib/seed-data';
import { getMaterias, saveMateria, topicStatus } from '@/lib/materias';
import { getSessions } from '@/lib/storage';
import { resetStorageForTests } from '@/lib/storage-cache';
import { localDayKey } from '@/lib/local-date';

describe('demo seed materias', () => {
  beforeEach(() => {
    resetStorageForTests();
    localStorage.clear();
  });

  it('stores two dated programmes that hold their classes and show every status', () => {
    saveMateria({
      id: 'old', name: 'Vieja', semester: { year: 2020, period: '1' },
      createdAt: '', updatedAt: '', topics: [], weeks: [], bibliography: [],
    });
    seedMockData();
    const withProgramme = getMaterias().filter((m) => m.weeks.length > 0);
    expect(withProgramme.map((m) => m.name).sort()).toEqual(['Base de Datos', 'Álgebra Lineal'].sort());
    expect(getMaterias().some((m) => m.id === 'old')).toBe(false);

    const algebra = withProgramme.find((m) => m.name === 'Álgebra Lineal')!;
    expect(algebra.weeks.every((w) => /^\d{4}-\d{2}-\d{2}$/.test(w.startDate ?? ''))).toBe(true);
    const classes = getSessions().filter((s) => s.materiaId === algebra.id);
    expect(classes).toHaveLength(3);
    const today = localDayKey(new Date());
    expect(classes.every((s) => (s.classDate ?? '') <= today)).toBe(true);
    const statuses = new Set(Object.values(topicStatus(algebra, classes, today)));
    expect([...statuses].sort()).toEqual(['pendiente', 'proximo', 'sin-clase', 'visto']);
  });
});
