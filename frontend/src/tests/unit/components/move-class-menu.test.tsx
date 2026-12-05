import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MoveClassMenu } from '@/components/materias/move-class-menu';
import { classWeek, getMateria, getMaterias, programmeToMateria, replaceProgramme, saveMateria } from '@/lib/materias';
import type { Materia } from '@/lib/materia-types';
import { getSessions, STORAGE_KEY } from '@/lib/storage';
import { resetStorageForTests } from '@/lib/storage-cache';
import type { StudySession } from '@/lib/types';

function session(id: string, extra: Partial<StudySession> = {}): StudySession {
  return {
    id,
    title: `Clase ${id}`,
    course: '',
    materiaId: '',
    createdAt: '2027-03-17T15:00:00.000Z',
    classDate: '2027-03-17',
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

const materia = (overrides: Partial<Materia> = {}): Materia => ({
  id: 'm1',
  name: 'Física I',
  semester: { year: 2027, period: '1' },
  createdAt: '2027-03-01T12:00:00.000Z',
  updatedAt: '2027-03-01T12:00:00.000Z',
  topics: [],
  weeks: [],
  bibliography: [],
  ...overrides,
});

const DATED = {
  weeks: [
    { index: 1, label: 'Semana 1', startDate: '2027-03-08', topics: [{ title: 'Cinemática' }] },
    { index: 2, label: 'Semana 2', startDate: '2027-03-15', topics: [{ title: 'Dinámica' }] },
  ],
  topicsWithoutWeek: [],
  bibliography: [],
};

const byId = (id: string) => getSessions().find((s) => s.id === id)!;

function moveTo(s: StudySession, materiaId: string, act?: (dialog: HTMLElement) => void) {
  render(<MoveClassMenu session={s} materias={getMaterias()} />);
  fireEvent.click(screen.getByRole('button', { name: `Mover ${s.title} a…` }));
  const dialog = screen.getByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText('Materia'), { target: { value: materiaId } });
  act?.(dialog);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
}

describe('MoveClassMenu placement', () => {
  beforeEach(() => {
    resetStorageForTests();
    localStorage.clear();
  });

  it('a class moved into a materia without a programme lands in its date week once one is imported', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([session('a')]));
    saveMateria(materia());
    moveTo(byId('a'), 'm1');

    expect(byId('a')).toMatchObject({ materiaId: 'm1', weekPlacement: 'ai', topicsPlacement: 'ai' });
    replaceProgramme(programmeToMateria(DATED, getMateria('m1')!));
    expect(classWeek(getMateria('m1')!, byId('a'))?.index).toBe(2);
  });

  it('a week picked from the list is a hand placement', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([session('a')]));
    saveMateria(programmeToMateria(DATED, materia()));
    const w1 = getMateria('m1')!.weeks[0].id;
    moveTo(byId('a'), 'm1', (dialog) => {
      fireEvent.change(within(dialog).getByLabelText('Semana'), { target: { value: w1 } });
    });
    expect(byId('a')).toMatchObject({ weekId: w1, weekPlacement: 'user', topicsPlacement: 'ai' });
  });

  it('choosing "Fuera de programa" from the list is a hand placement too', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([session('a')]));
    saveMateria(programmeToMateria(DATED, materia()));
    const w1 = getMateria('m1')!.weeks[0].id;
    moveTo(byId('a'), 'm1', (dialog) => {
      fireEvent.change(within(dialog).getByLabelText('Semana'), { target: { value: w1 } });
      fireEvent.change(within(dialog).getByLabelText('Semana'), { target: { value: '' } });
    });
    expect(byId('a').weekPlacement).toBe('user');
    expect(classWeek(getMateria('m1')!, byId('a'))).toBeNull();
  });

  it('changing only the materia leaves the week to the date', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([session('a')]));
    saveMateria(programmeToMateria(DATED, materia()));
    moveTo(byId('a'), 'm1');
    expect(byId('a').weekPlacement).toBe('ai');
    expect(classWeek(getMateria('m1')!, byId('a'))?.index).toBe(2);
  });
});
