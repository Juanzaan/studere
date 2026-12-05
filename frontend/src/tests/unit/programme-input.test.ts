import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const photoToDataUrl = vi.fn();
vi.mock('@/lib/image-downscale', () => ({ photoToDataUrl: (...args: unknown[]) => photoToDataUrl(...args) }));

// pdfjs is loaded lazily; the mock stands in for the real reader.
const getDocument = vi.fn();
vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
  getDocument: (...args: unknown[]) => getDocument(...args),
  GlobalWorkerOptions: { workerPort: {} },
}));

import { photosNotice, programmeKind, readProgrammeFile, readProgrammePhotos } from '@/lib/programme-input';
import { MAX_PROGRAMME_IMAGES_BYTES, MAX_PROGRAMME_TEXT } from '@/lib/materia-types';

const bytesOf = (images: string[]) => images.reduce((sum, url) => sum + Math.floor(((url.length - url.indexOf(',') - 1) * 3) / 4), 0);
/** A JPEG data URL whose size follows the requested quality and side, like a real encoder. */
const jpeg = (kb: number) => 'data:image/jpeg;base64,' + 'A'.repeat(Math.round((kb * 1024 * 4) / 3));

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
    expect(result).toEqual({
      images: Array(4).fill('data:image/jpeg;base64,BBBB'),
      notice: 'Usamos 4 de 6 páginas del PDF. Revisá que estén todos los temas.',
    });
    expect(render).toHaveBeenCalledTimes(4);
  });
});

describe('what was left out is reported', () => {
  beforeEach(() => {
    photoToDataUrl.mockReset();
    getDocument.mockReset();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('a short PDF has no notice', async () => {
    pdfWith(['Programa de Física I. Unidad 1: Cinemática, MRU y MRUV.']);
    const result = await readProgrammeFile(file('programa.pdf', '%PDF', 'application/pdf'));
    expect(result).not.toHaveProperty('notice');
  });

  it('a PDF over the text limit says how many pages were read', async () => {
    // 10 pages of 9 000 letters: the first 4 fit in 40 000 characters.
    pdfWith(Array.from({ length: 10 }, (_, i) => `${i}`.repeat(9000)));
    const result = await readProgrammeFile(file('largo.pdf', '%PDF', 'application/pdf'));
    expect('text' in result && result.text.length).toBe(MAX_PROGRAMME_TEXT);
    expect(result.notice).toBe('El PDF es muy largo: leímos las primeras 4 páginas. Revisá que estén todos los temas.');
  });

  it('says "la primera página" when only one page fits', async () => {
    pdfWith(['a'.repeat(30000), 'b'.repeat(30000)]);
    const result = await readProgrammeFile(file('largo.pdf', '%PDF', 'application/pdf'));
    expect(result.notice).toBe('El PDF es muy largo: leímos la primera página. Revisá que estén todos los temas.');
  });

  it('a text file over the limit says it was cut', async () => {
    const result = await readProgrammeFile(file('programa.txt', 'a'.repeat(MAX_PROGRAMME_TEXT + 10)));
    expect(result.notice).toBe('El archivo es muy largo: leímos el principio. Revisá que estén todos los temas.');
  });

  it('a scanned PDF with more pages than images says how many were used', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,BBBB');
    pdfWith(['', '', '', '', '', '']);
    const result = await readProgrammeFile(file('escaneado.pdf', '%PDF', 'application/pdf'));
    expect(result.notice).toBe('Usamos 4 de 6 páginas del PDF. Revisá que estén todos los temas.');
  });

  it('a scanned PDF whose pages do not fit the size budget says how many were used', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
    // Each page is 1 MB even at the smallest encoding: only two fit.
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(jpeg(1000));
    pdfWith(['', '', '']);
    const result = await readProgrammeFile(file('escaneado.pdf', '%PDF', 'application/pdf'));
    expect('images' in result && result.images).toHaveLength(2);
    expect(result.notice).toBe('Usamos 2 de 3 páginas del PDF por el tamaño. Revisá que estén todos los temas.');
  });

  it('photos left out for size are reported', () => {
    expect(photosNotice(4, 4)).toBeUndefined();
    expect(photosNotice(3, 4)).toBe('Usamos 3 de 4 fotos por el tamaño. Revisá que estén todos los temas.');
  });
});

describe('image budget and repeated reads', () => {
  beforeEach(() => {
    photoToDataUrl.mockReset();
    getDocument.mockReset();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('re-encodes scanned pages until all four fit under the server cap', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
    // ~1 MB a page at the first quality: four of them are over the cap.
    const toDataURL = vi
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockImplementation(function (this: HTMLCanvasElement, _type?: string, quality?: number) {
        return jpeg(((quality ?? 0.8) / 0.8) * (this.width / 1400) * 1000);
      });
    pdfWith(['', '', '', '']);
    const result = await readProgrammeFile(file('escaneado.pdf', '%PDF', 'application/pdf'));
    expect('images' in result && result.images).toHaveLength(4);
    const images = (result as { images: string[] }).images;
    expect(bytesOf(images)).toBeLessThanOrEqual(MAX_PROGRAMME_IMAGES_BYTES);
    expect(toDataURL.mock.calls.length).toBeGreaterThan(4);
  });

  it('shrinks photos that together are over the cap', async () => {
    photoToDataUrl.mockImplementation(async (_file: File, side: number, quality: number) => jpeg((side / 1400) * (quality / 0.8) * 1000));
    const photos = [1, 2, 3, 4].map((n) => file(`foto${n}.jpg`, 'x', 'image/jpeg'));
    const images = await readProgrammePhotos(photos);
    expect(images).toHaveLength(4);
    expect(bytesOf(images)).toBeLessThanOrEqual(MAX_PROGRAMME_IMAGES_BYTES);
  });

  it('refuses more than four photos or a file that is not a photo', async () => {
    const photos = [1, 2, 3, 4, 5].map((n) => file(`foto${n}.jpg`, 'x', 'image/jpeg'));
    await expect(readProgrammePhotos(photos)).rejects.toThrow(/hasta 4 fotos/);
    await expect(readProgrammePhotos([file('a.jpg', 'x', 'image/jpeg'), file('b.pdf', 'x')])).rejects.toThrow(/hasta 4 fotos/);
  });

  it('reads two PDFs one after the other, the first destroyed before the second opens', async () => {
    const order: string[] = [];
    const docFor = (text: string) => ({
      numPages: 1,
      getPage: async () => ({
        getTextContent: async () => ({ items: [{ str: text }] }),
        cleanup: vi.fn(),
      }),
      destroy: vi.fn(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        order.push(`destroyed ${text.slice(0, 5)}`);
      }),
    });
    getDocument.mockImplementation(() => {
      order.push('open');
      return { promise: Promise.resolve(docFor(order.length === 1 ? 'Primero programa con texto suficiente para leer' : 'Segundo programa con texto suficiente para leer')) };
    });
    const pdf = (name: string) => file(name, '%PDF', 'application/pdf');
    const [first, second] = await Promise.all([readProgrammeFile(pdf('a.pdf')), readProgrammeFile(pdf('b.pdf'))]);
    expect(first).toEqual({ text: expect.stringContaining('Primero') });
    expect(second).toEqual({ text: expect.stringContaining('Segundo') });
    expect(order).toEqual(['open', 'destroyed Prime', 'open', 'destroyed Segun']);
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
