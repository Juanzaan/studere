import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const photoToDataUrl = vi.fn();
vi.mock('@/lib/image-downscale', () => ({ photoToDataUrl: (...args: unknown[]) => photoToDataUrl(...args) }));

// pdfjs is loaded lazily; the mock stands in for the real reader.
const getDocument = vi.fn();
vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
  getDocument: (...args: unknown[]) => getDocument(...args),
  GlobalWorkerOptions: { workerPort: {} },
}));

import { programmeKind, readProgrammeFile } from '@/lib/programme-input';

function pdfWith(pages: string[]) {
  const render = vi.fn(() => ({ promise: Promise.resolve() }));
  const doc = {
    numPages: pages.length,
    getPage: vi.fn(async (n: number) => ({
      getTextContent: async () => ({ items: pages[n - 1] ? [{ str: pages[n - 1] }] : [] }),
      getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
      render,
      cleanup: vi.fn(),
    })),
    destroy: vi.fn(async () => {}),
  };
  getDocument.mockReturnValue({ promise: Promise.resolve(doc) });
  return { doc, render };
}

const file = (name: string, content: string, type = '') => new File([content], name, { type });

describe('readProgrammeFile', () => {
  beforeEach(() => {
    photoToDataUrl.mockReset();
    getDocument.mockReset();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the text of a .txt file', async () => {
    await expect(readProgrammeFile(file('programa.txt', 'Semana 1: Cinemática', 'text/plain'))).resolves.toEqual({
      text: 'Semana 1: Cinemática',
    });
  });

  it('returns the text of a .csv file', async () => {
    const csv = 'semana,tema\n1,Cinemática\n2,Dinámica';
    await expect(readProgrammeFile(file('programa.csv', csv, 'text/csv'))).resolves.toEqual({ text: csv });
  });

  it('returns a downscaled image for a .png', async () => {
    photoToDataUrl.mockResolvedValue('data:image/jpeg;base64,AAAA');
    const png = file('programa.png', 'png', 'image/png');
    await expect(readProgrammeFile(png)).resolves.toEqual({ images: ['data:image/jpeg;base64,AAAA'] });
    expect(photoToDataUrl).toHaveBeenCalledWith(png, expect.any(Number), expect.any(Number));
  });

  it('rejects an Excel file with the CSV message', async () => {
    await expect(readProgrammeFile(file('programa.xlsx', 'PK'))).rejects.toThrow('Guardalo como CSV y subilo de nuevo');
    await expect(readProgrammeFile(file('programa.xls', 'x', 'application/vnd.ms-excel'))).rejects.toThrow(
      'Guardalo como CSV y subilo de nuevo',
    );
  });

  it('rejects other files', async () => {
    await expect(readProgrammeFile(file('programa.docx', 'PK'))).rejects.toThrow(/PDF/);
  });

  it('rejects an empty text file', async () => {
    await expect(readProgrammeFile(file('programa.txt', '   '))).rejects.toThrow(/vacío/);
  });

  it('reads the text of a PDF that has text', async () => {
    const { render } = pdfWith(['Programa de Física I. Unidad 1: Cinemática, MRU y MRUV.', 'Unidad 2: Dinámica, leyes de Newton y aplicaciones.']);
    const result = await readProgrammeFile(file('programa.pdf', '%PDF', 'application/pdf'));
    expect(result).toEqual({ text: expect.stringContaining('Unidad 2: Dinámica') });
    expect(render).not.toHaveBeenCalled();
  });

  it('renders at most four pages of a scanned PDF to images', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillStyle: '', fillRect: vi.fn() } as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,BBBB');
    const { render } = pdfWith(['', '', '', '', '', '']);
    const result = await readProgrammeFile(file('escaneado.pdf', '%PDF', 'application/pdf'));
    expect(result).toEqual({ images: Array(4).fill('data:image/jpeg;base64,BBBB') });
    expect(render).toHaveBeenCalledTimes(4);
  });
});

describe('programmeKind', () => {
  it('names the kind stored in programmeSource', () => {
    expect(programmeKind(file('a.pdf', ''))).toBe('pdf');
    expect(programmeKind(file('a.csv', ''))).toBe('csv');
    expect(programmeKind(file('a.jpg', '', 'image/jpeg'))).toBe('image');
    expect(programmeKind(file('a.txt', ''))).toBe('text');
  });
});
