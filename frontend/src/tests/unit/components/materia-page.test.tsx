import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/materias/m1',
}));
vi.mock('@clerk/nextjs', () => ({ useAuth: () => ({ getToken: vi.fn().mockResolvedValue('t') }) }));

import { MateriaPage } from '@/components/materias/materia-page';
import { saveMateria, getMateria } from '@/lib/materias';
import type { Materia } from '@/lib/materia-types';
import { getSessions, STORAGE_KEY } from '@/lib/storage';
import { resetStorageForTests } from '@/lib/storage-cache';
import type { StudySession } from '@/lib/types';

function session(id: string, extra: Partial<StudySession> = {}): StudySession {
  return {
    id,
    title: `Clase ${id}`,
    course: 'Física I',
    materiaId: 'm1',
    createdAt: '2026-11-10T15:00:00.000Z',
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

const TOPICS = [
  { id: 't1', title: 'Cinemática', order: 0 },
  { id: 't2', title: 'Dinámica', order: 1 },
  { id: 't3', title: 'Trabajo y energía', order: 2 },
  { id: 't4', title: 'Impulso', order: 3 },
];

function materia(overrides: Partial<Materia> = {}): Materia {
  return {
    id: 'm1',
    name: 'Física I',
    semester: { year: 2026, period: '2' },
    createdAt: '2026-11-01T12:00:00.000Z',
    updatedAt: '2026-11-01T12:00:00.000Z',
    topics: TOPICS,
    // Stored out of order: the page lists them by index.
    weeks: [
      { id: 'w2', index: 2, label: 'Semana 2', startDate: '2026-11-16', topicIds: ['t2'] },
      { id: 'w1', index: 1, label: 'Semana 1', startDate: '2026-11-09', topicIds: ['t1'] },
      { id: 'w3', index: 3, label: 'Semana 3', startDate: '2026-11-23', topicIds: ['t3'], noClass: true },
      { id: 'w4', index: 4, label: 'Semana 4', startDate: '2026-11-30', topicIds: ['t4'] },
    ],
    bibliography: [{ id: 'b1', raw: 'Resnick, Física, Vol. 1' }],
    ...overrides,
  };
}

function seed(sessions: StudySession[], m: Materia = materia()) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  saveMateria(m);
}

const week = (index: number) => document.getElementById(`semana-${index}`)!;
const byId = (id: string) => getSessions().find((s) => s.id === id)!;

describe('MateriaPage', () => {
  beforeEach(() => {
    resetStorageForTests();
    localStorage.clear();
    push.mockClear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 5, 12));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('lists the weeks in order with their topics, status chips and classes', () => {
    seed([
      session('a', { classDate: '2026-11-10', topicIds: ['t1'] }),
      session('b', { classDate: '2026-10-01' }),
    ]);
    render(<MateriaPage materiaId="m1" />);

    expect(screen.getByRole('heading', { level: 1, name: 'Física I' })).toBeInTheDocument();
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings.slice(0, 4)).toEqual([
      expect.stringContaining('Semana 1'),
      expect.stringContaining('Semana 2'),
      expect.stringContaining('Semana 3'),
      expect.stringContaining('Semana 4'),
    ]);

    expect(within(week(1)).getByText('Cinemática')).toBeInTheDocument();
    expect(within(week(1)).getByText('Visto')).toBeInTheDocument();
    expect(within(week(1)).getByRole('link', { name: /Clase a/ })).toHaveAttribute('href', '/sessions/a');
    expect(within(week(2)).getByText('Sin clase')).toBeInTheDocument();
    // "No hubo clase" week: not a gap.
    expect(within(week(3)).getByText('Pendiente')).toBeInTheDocument();
    expect(within(week(3)).getByText('No hubo clase')).toBeInTheDocument();
    // The week running today.
    expect(within(week(4)).getByText('Próximo')).toBeInTheDocument();

    const outside = screen.getByRole('region', { name: 'Fuera de programa' });
    expect(within(outside).getByRole('link', { name: /Clase b/ })).toBeInTheDocument();
    expect(screen.getByText('Resnick, Física, Vol. 1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Grabar clase/ })).toHaveAttribute('href', '/dashboard?nueva=1&materia=m1');
  });

  it('undated weeks show visto or pendiente only', () => {
    const undated = materia({
      weeks: materia().weeks.map(({ startDate: _startDate, ...week }) => week),
    });
    seed([session('a', { classDate: '2026-11-10', topicIds: ['t1'], weekId: 'w1' })], undated);
    render(<MateriaPage materiaId="m1" />);

    expect(screen.getAllByText('Visto')).toHaveLength(1);
    expect(screen.getAllByText('Pendiente')).toHaveLength(3);
    expect(screen.queryByText('Sin clase')).toBeNull();
    expect(screen.queryByText('Próximo')).toBeNull();
  });

  it('"Mover a…" places week and topics by hand', () => {
    seed([session('a', { classDate: '2026-11-10', weekPlacement: 'ai', topicsPlacement: 'ai' })]);
    render(<MateriaPage materiaId="m1" />);

    fireEvent.click(within(week(1)).getByRole('button', { name: 'Mover Clase a a…' }));
    const dialog = screen.getByRole('dialog', { name: 'Mover Clase a' });
    fireEvent.change(within(dialog).getByLabelText('Semana'), { target: { value: 'w2' } });
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Dinámica' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));

    const moved = byId('a');
    expect(moved.weekId).toBe('w2');
    expect(moved.topicIds).toEqual(['t2']);
    expect(moved.weekPlacement).toBe('user');
    expect(moved.topicsPlacement).toBe('user');
    expect(within(week(2)).getByRole('link', { name: /Clase a/ })).toBeInTheDocument();
  });

  it('"No hubo clase" toggles the week override', () => {
    seed([]);
    render(<MateriaPage materiaId="m1" />);
    fireEvent.click(within(week(2)).getByRole('button', { name: 'Opciones de Semana 2' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'No hubo clase' }));
    expect(getMateria('m1')!.weeks.find((w) => w.id === 'w2')!.noClass).toBe(true);
    expect(within(week(2)).queryByText('Sin clase')).toBeNull();
  });

  it('the delete dialog keeps the classes by default, in Sin materia', () => {
    seed([session('a', { classDate: '2026-11-10' }), session('b', { classDate: '2026-11-17' })]);
    render(<MateriaPage materiaId="m1" />);

    fireEvent.click(screen.getByRole('button', { name: 'Opciones de la materia' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Eliminar materia' }));
    const dialog = screen.getByRole('dialog', { name: 'Eliminar Física I' });
    expect(within(dialog).getByRole('radio', { name: /Mover sus clases a Sin materia/ })).toBeChecked();
    expect(within(dialog).getByRole('radio', { name: /Borrar también sus 2 clases/ })).not.toBeChecked();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Eliminar materia' }));

    expect(getSessions().map((s) => s.id).sort()).toEqual(['a', 'b']);
    expect(getSessions().every((s) => s.materiaId === '' && s.course === '')).toBe(true);
    expect(getMateria('m1')).toBeNull();
    expect(push).toHaveBeenCalledWith('/materias');
  });

  it('deleting the classes too asks once more before it deletes', () => {
    seed([session('a', { classDate: '2026-11-10' })]);
    render(<MateriaPage materiaId="m1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Opciones de la materia' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Eliminar materia' }));
    const dialog = screen.getByRole('dialog', { name: 'Eliminar Física I' });
    fireEvent.click(within(dialog).getByRole('radio', { name: /Borrar también su clase/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Borrar materia y 1 clase' }));
    expect(getSessions()).toHaveLength(1);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sí, borrar todo' }));
    expect(getSessions()).toHaveLength(0);
  });

  it('invites to build the programme when there is none', () => {
    seed([], materia({ topics: [], weeks: [], bibliography: [] }));
    render(<MateriaPage materiaId="m1" />);
    expect(screen.getByRole('button', { name: 'Armalo a mano' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cargá el programa/ })).toBeEnabled();
  });

  it('"Cargá el programa" and the header menu open the programme import', () => {
    seed([], materia({ topics: [], weeks: [], bibliography: [] }));
    const { unmount } = render(<MateriaPage materiaId="m1" />);
    fireEvent.click(screen.getByRole('button', { name: /Cargá el programa/ }));
    expect(screen.getByLabelText(/Subí el programa/)).toBeInTheDocument();
    unmount();

    render(<MateriaPage materiaId="m1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Opciones de la materia' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Cargar programa' }));
    expect(screen.getByLabelText(/Subí el programa/)).toBeInTheDocument();
  });
});
