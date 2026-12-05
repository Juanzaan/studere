import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

vi.mock('@clerk/nextjs', () => ({ useAuth: () => ({ getToken: vi.fn().mockResolvedValue('t') }) }));
const importProgramme = vi.fn();
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  importProgramme: (...args: unknown[]) => importProgramme(...args),
}));
const readProgrammeFile = vi.fn();
vi.mock('@/lib/programme-input', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/programme-input')>()),
  readProgrammeFile: (...args: unknown[]) => readProgrammeFile(...args),
}));

import { ProgrammeImport } from '@/components/materias/programme-import';
import { ProgrammeImportError } from '@/lib/api';
import { getMateria, saveMateria } from '@/lib/materias';
import type { Materia, ProgrammeDraft } from '@/lib/materia-types';
import { getSessions, STORAGE_KEY } from '@/lib/storage';
import { resetStorageForTests } from '@/lib/storage-cache';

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

const DRAFT: ProgrammeDraft = {
  weeks: [
    { index: 1, label: 'Unidad 1', topics: [{ title: 'Cinemática' }] },
    { index: 2, label: 'Semana 2', topics: [{ title: 'Dinámica' }] },
  ],
  topicsWithoutWeek: [],
  bibliography: [{ raw: 'Resnick, Física' }],
};

function pickFile(name: string) {
  const input = screen.getByLabelText(/Subí el programa/) as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File(['x'], name)] } });
}

describe('ProgrammeImport', () => {
  beforeEach(() => {
    resetStorageForTests();
    localStorage.clear();
    localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
    importProgramme.mockReset();
    readProgrammeFile.mockReset();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows what was left out of a long file on the review screen, and does not send the notice', async () => {
    saveMateria(EMPTY);
    const notice = 'El PDF es muy largo: leímos las primeras 4 páginas. Revisá que estén todos los temas.';
    readProgrammeFile.mockResolvedValue({ text: 'Programa', notice });
    importProgramme.mockResolvedValue(DRAFT);
    render(<ProgrammeImport materia={EMPTY} onDone={vi.fn()} />);
    pickFile('programa.pdf');
    expect(await screen.findByDisplayValue('Cinemática')).toBeInTheDocument();
    expect(screen.getByText(notice)).toBeInTheDocument();
    expect(importProgramme).toHaveBeenCalledWith({ text: 'Programa' }, 't');
  });

  it('shows the extracted programme for review and saves nothing before "Guardar programa"', async () => {
    saveMateria(EMPTY);
    readProgrammeFile.mockResolvedValue({ text: 'Programa' });
    importProgramme.mockResolvedValue(DRAFT);
    const onDone = vi.fn();
    render(<ProgrammeImport materia={EMPTY} onDone={onDone} />);
    pickFile('programa.pdf');

    expect(await screen.findByDisplayValue('Cinemática')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Resnick, Física')).toBeInTheDocument();
    expect(importProgramme).toHaveBeenCalledWith({ text: 'Programa' }, 't');
    // Nothing stored while reviewing.
    expect(getMateria('m1')!.weeks).toHaveLength(0);

    fireEvent.change(screen.getByDisplayValue('Dinámica'), { target: { value: 'Leyes de Newton' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar programa' }));

    const stored = getMateria('m1')!;
    expect(stored.weeks.map((w) => w.label)).toEqual(['Unidad 1', 'Semana 2']);
    expect(stored.topics.map((t) => t.title)).toEqual(['Cinemática', 'Leyes de Newton']);
    expect(stored.programmeSource).toMatchObject({ fileName: 'programa.pdf', kind: 'pdf' });
    expect(onDone).toHaveBeenCalled();
  });

  it('cancelling the review stores nothing', async () => {
    saveMateria(EMPTY);
    readProgrammeFile.mockResolvedValue({ text: 'Programa' });
    importProgramme.mockResolvedValue(DRAFT);
    const onDone = vi.fn();
    render(<ProgrammeImport materia={EMPTY} onDone={onDone} />);
    pickFile('programa.txt');
    await screen.findByDisplayValue('Cinemática');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onDone).toHaveBeenCalled();
    expect(getMateria('m1')!.weeks).toHaveLength(0);
  });

  it('reads pasted text', async () => {
    readProgrammeFile.mockResolvedValue({ text: 'nada' });
    importProgramme.mockResolvedValue(DRAFT);
    render(<ProgrammeImport materia={EMPTY} onDone={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/pegá el texto/i), { target: { value: 'Semana 1: Cinemática' } });
    fireEvent.click(screen.getByRole('button', { name: 'Leer el texto' }));
    expect(await screen.findByDisplayValue('Cinemática')).toBeInTheDocument();
    expect(importProgramme).toHaveBeenCalledWith({ text: 'Semana 1: Cinemática' }, 't');
    expect(readProgrammeFile).not.toHaveBeenCalled();
  });

  it('on failure offers an empty programme to build by hand', async () => {
    readProgrammeFile.mockResolvedValue({ images: ['data:image/jpeg;base64,AAAA'] });
    importProgramme.mockRejectedValue(new Error('boom'));
    render(<ProgrammeImport materia={EMPTY} onDone={vi.fn()} />);
    pickFile('foto.jpg');
    expect(await screen.findByText('No pudimos leerlo; armalo a mano o probá con otra foto')).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre de Semana 1')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Guardar programa' })).toBeInTheDocument();
  });

  it('says when the daily limit is reached, and still offers the editor', async () => {
    readProgrammeFile.mockResolvedValue({ text: 'Programa' });
    importProgramme.mockRejectedValue(new ProgrammeImportError('Llegaste al límite diario de la demo para esta función.', 429));
    render(<ProgrammeImport materia={EMPTY} onDone={vi.fn()} />);
    pickFile('programa.txt');
    expect(await screen.findByText(/Llegaste al límite diario/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar programa' })).toBeInTheDocument();
  });

  it("shows the server's own message for a refused request", async () => {
    readProgrammeFile.mockResolvedValue({ images: ['data:image/jpeg;base64,AAAA'] });
    importProgramme.mockRejectedValue(
      new ProgrammeImportError('La lectura de fotos no está habilitada en este servidor. Subí el programa en PDF con texto o pegalo.', 503),
    );
    render(<ProgrammeImport materia={EMPTY} onDone={vi.fn()} />);
    pickFile('foto.jpg');
    expect(await screen.findByText(/La lectura de fotos no está habilitada/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar programa' })).toBeInTheDocument();
  });

  it('shows "Leyendo" and locks the picker while the file itself is read', async () => {
    let finish: (value: unknown) => void = () => {};
    readProgrammeFile.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    importProgramme.mockResolvedValue(DRAFT);
    render(<ProgrammeImport materia={EMPTY} onDone={vi.fn()} />);
    pickFile('programa.pdf');
    expect(await screen.findByText('Leyendo el programa…')).toBeInTheDocument();
    expect(screen.getByLabelText(/Subí el programa/)).toBeDisabled();
    expect(screen.getByLabelText(/pegá el texto/i)).toBeDisabled();
    finish({ text: 'Programa' });
    expect(await screen.findByDisplayValue('Cinemática')).toBeInTheDocument();
  });

  it('shows the CSV message for an Excel file and stays on the picker', async () => {
    readProgrammeFile.mockRejectedValue(new Error('Guardalo como CSV y subilo de nuevo'));
    render(<ProgrammeImport materia={EMPTY} onDone={vi.fn()} />);
    pickFile('programa.xlsx');
    expect(await screen.findByText('Guardalo como CSV y subilo de nuevo')).toBeInTheDocument();
    expect(importProgramme).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Guardar programa' })).not.toBeInTheDocument();
  });

  it('asks before replacing an existing programme and moves classes by the rules', async () => {
    const old: Materia = {
      ...EMPTY,
      topics: [{ id: 't9', title: 'Óptica', order: 0 }],
      weeks: [{ id: 'w9', index: 9, label: 'Semana 9', topicIds: ['t9'] }],
    };
    saveMateria(old);
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          id: 's1',
          title: 'Clase s1',
          course: 'Física I',
          materiaId: 'm1',
          createdAt: '2027-03-10T15:00:00.000Z',
          weekId: 'w9',
          topicIds: ['t9'],
          weekPlacement: 'ai',
          topicsPlacement: 'ai',
        },
      ]),
    );
    resetStorageForTests();
    readProgrammeFile.mockResolvedValue({ text: 'Programa' });
    importProgramme.mockResolvedValue(DRAFT);
    render(<ProgrammeImport materia={old} onDone={vi.fn()} />);
    pickFile('programa.txt');
    await screen.findByDisplayValue('Cinemática');

    fireEvent.click(screen.getByRole('button', { name: 'Guardar programa' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Esto reemplaza el programa actual/)).toBeInTheDocument();
    expect(getMateria('m1')!.weeks.map((w) => w.id)).toEqual(['w9']);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Reemplazar' }));
    await waitFor(() => expect(getMateria('m1')!.weeks).toHaveLength(2));
    const s1 = getSessions().find((s) => s.id === 's1')!;
    expect(s1.weekId).toBeUndefined();
    expect(s1.topicIds).toBeUndefined();
  });
});
