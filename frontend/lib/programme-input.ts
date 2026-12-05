/**
 * Reading a course programme in the browser before it goes to
 * `/api/import-programme`: text and CSV files as text, photos downscaled,
 * PDFs as their text, or (when the pages have little or no text, as in a
 * scan) the first four pages rendered as downscaled images. Images are
 * re-encoded until together they fit the route's cap. PDF.js is loaded only
 * when a PDF is chosen.
 */

import { photoToDataUrl } from "@/lib/image-downscale";
import { MAX_PROGRAMME_IMAGES, MAX_PROGRAMME_IMAGES_BYTES, MAX_PROGRAMME_TEXT } from "@/lib/materia-types";

export type ProgrammeInput = { text: string } | { images: string[] };
/**
 * A read programme: what goes to the route, plus `notice` (only for the
 * review screen, never sent) when part of the file was left out.
 */
export type ProgrammeRead = ProgrammeInput & { notice?: string };
export type ProgrammeKind = "text" | "csv" | "pdf" | "image";

/** Longest side of a photo or rendered page; smaller when several do not fit the cap together. */
const IMAGE_MAX_SIDE = 1400;
const IMAGE_QUALITY = 0.8;
/** Below this many letters per page on average, a PDF is treated as scanned. */
const MIN_TEXT_PER_PAGE = 30;
/** Pages read for text; programmes are a few pages long. */
const MAX_TEXT_PAGES = 40;

export const EXCEL_MESSAGE = "Guardalo como CSV y subilo de nuevo";
export const UNSUPPORTED_MESSAGE = "Subí el programa como PDF, foto, CSV o texto.";

function extension(file: File): string {
  const dot = file.name.lastIndexOf(".");
  return dot === -1 ? "" : file.name.slice(dot + 1).toLowerCase();
}

/** The kind stored in `Materia.programmeSource`; null for files that cannot be read. */
export function programmeKind(file: File): ProgrammeKind | null {
  const ext = extension(file);
  const type = file.type.toLowerCase();
  if (ext === "pdf" || type === "application/pdf") return "pdf";
  if (ext === "csv" || type === "text/csv") return "csv";
  if (["png", "jpg", "jpeg", "webp", "heic", "heif"].includes(ext) || type.startsWith("image/")) return "image";
  if (["txt", "md"].includes(ext) || type === "text/plain" || type === "text/markdown") return "text";
  return null;
}

function isSpreadsheet(file: File): boolean {
  return (
    ["xlsx", "xls", "xlsm", "ods", "numbers"].includes(extension(file)) ||
    /spreadsheet|ms-excel/.test(file.type.toLowerCase())
  );
}

const CHECK_TOPICS = "Revisá que estén todos los temas.";

/** Whitespace tidied, not cut. */
function tidy(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function cleanText(text: string): string {
  const trimmed = tidy(text);
  if (!trimmed) throw new Error("El archivo está vacío.");
  return trimmed.slice(0, MAX_PROGRAMME_TEXT);
}

/** A text or CSV file, with a notice when it was over the text limit. */
function readTextFile(text: string): ProgrammeRead {
  const cleaned = cleanText(text);
  return tidy(text).length > MAX_PROGRAMME_TEXT
    ? { text: cleaned, notice: `El archivo es muy largo: leímos el principio. ${CHECK_TOPICS}` }
    : { text: cleaned };
}

/** The notice for photos left out to fit the size budget; undefined when all were used. */
export function photosNotice(used: number, total: number): string | undefined {
  return used < total ? `Usamos ${used} de ${total} fotos por el tamaño. ${CHECK_TOPICS}` : undefined;
}

/**
 * How many whole pages of `pages` (in order, joined as `cleanText` joins
 * them) fit in the text limit.
 */
function pagesThatFit(pages: string[]): number {
  let length = 0;
  for (let i = 0; i < pages.length; i++) {
    length += (i > 0 ? 2 : 0) + tidy(pages[i]).length;
    if (length > MAX_PROGRAMME_TEXT) return i;
  }
  return pages.length;
}

/**
 * Read one programme file. Text and CSV come back as text; a photo as one
 * downscaled JPEG; a PDF as its text, or as up to four page images when it
 * is scanned. Excel files are refused with {@link EXCEL_MESSAGE}. When part
 * of the file was left out (text over the limit, pages past the first ones,
 * images dropped for size), `notice` says so.
 */
export async function readProgrammeFile(file: File): Promise<ProgrammeRead> {
  if (isSpreadsheet(file)) throw new Error(EXCEL_MESSAGE);
  const kind = programmeKind(file);
  if (kind === "text" || kind === "csv") return readTextFile(await file.text());
  if (kind === "image") return { images: await readProgrammePhotos([file]) };
  if (kind === "pdf") return readPdf(file);
  throw new Error(UNSUPPORTED_MESSAGE);
}

type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");

/**
 * PDF.js, loaded on first use. The legacy build runs on the older Safari and
 * Chrome versions students still have; its worker is bundled by Next from
 * `lib/pdf-worker.ts` and started here.
 */
async function loadPdfJs(): Promise<PdfJs> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (!pdfjs.GlobalWorkerOptions.workerPort && typeof Worker !== "undefined") {
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(new URL("./pdf-worker.ts", import.meta.url), { type: "module" });
  }
  return pdfjs;
}

/**
 * Encodings tried in turn until the images fit `MAX_PROGRAMME_IMAGES_BYTES`
 * together: first full size, then lower quality, then smaller.
 */
const ENCODINGS = [
  { side: IMAGE_MAX_SIDE, quality: IMAGE_QUALITY },
  { side: IMAGE_MAX_SIDE, quality: 0.65 },
  { side: 1100, quality: 0.6 },
  { side: 900, quality: 0.55 },
  { side: 700, quality: 0.5 },
] as const;

/** Decoded size in bytes of a base64 data URL. */
function dataUrlBytes(url: string): number {
  return Math.floor(((url.length - url.indexOf(",") - 1) * 3) / 4);
}

/**
 * Encode images with the first of {@link ENCODINGS} under which all of them
 * fit the server's cap. If even the smallest does not fit, the last pages are
 * left out (at least one is kept).
 */
async function fitImages(count: number, encode: (index: number, side: number, quality: number) => Promise<string>): Promise<string[]> {
  let images: string[] = [];
  for (const { side, quality } of ENCODINGS) {
    images = [];
    for (let i = 0; i < count; i++) images.push(await encode(i, side, quality));
    if (images.reduce((sum, url) => sum + dataUrlBytes(url), 0) <= MAX_PROGRAMME_IMAGES_BYTES) return images;
  }
  while (images.length > 1 && images.reduce((sum, url) => sum + dataUrlBytes(url), 0) > MAX_PROGRAMME_IMAGES_BYTES) images.pop();
  return images;
}

/**
 * Several photos of one programme (up to four), downscaled so that together
 * they fit the server's cap.
 */
export async function readProgrammePhotos(files: File[]): Promise<string[]> {
  if (files.length === 0 || files.length > MAX_PROGRAMME_IMAGES || files.some((file) => programmeKind(file) !== "image")) {
    throw new Error(`Elegí un solo archivo, o hasta ${MAX_PROGRAMME_IMAGES} fotos.`);
  }
  return fitImages(files.length, (i, side, quality) => photoToDataUrl(files[i], side, quality));
}

/** A canvas scaled down to `side` on its longest edge (the same canvas when it is already that small). */
function scaledCanvas(source: HTMLCanvasElement, side: number): HTMLCanvasElement {
  const scale = Math.min(1, side / Math.max(source.width, source.height));
  if (scale === 1) return source;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * PDFs are read one at a time: they share one worker port, and a document is
 * destroyed (awaited) before the next one opens, as PDF.js requires.
 */
let pdfQueue: Promise<unknown> = Promise.resolve();

function readPdf(file: File): Promise<ProgrammeRead> {
  const run = pdfQueue.then(() => readPdfNow(file));
  pdfQueue = run.catch(() => undefined);
  return run;
}

async function readPdfNow(file: File): Promise<ProgrammeRead> {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  let doc: Awaited<ReturnType<PdfJs["getDocument"]>["promise"]>;
  try {
    doc = await pdfjs.getDocument({ data }).promise;
  } catch {
    throw new Error("No pudimos abrir el PDF. Probá con otro archivo o con una foto.");
  }
  try {
    const pages = Math.min(doc.numPages, MAX_TEXT_PAGES);
    const texts: string[] = [];
    for (let n = 1; n <= pages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      texts.push(
        content.items
          .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : " ") : ""))
          .join(""),
      );
      page.cleanup();
    }
    const letters = texts.join("").replace(/\s+/g, "").length;
    if (letters >= MIN_TEXT_PER_PAGE * pages) {
      const text = cleanText(texts.join("\n\n"));
      const read = pagesThatFit(texts);
      if (read >= doc.numPages) return { text };
      const notice =
        read === 0
          ? `El PDF es muy largo: leímos el principio. ${CHECK_TOPICS}`
          : read === 1
            ? `El PDF es muy largo: leímos la primera página. ${CHECK_TOPICS}`
            : `El PDF es muy largo: leímos las primeras ${read} páginas. ${CHECK_TOPICS}`;
      return { text, notice };
    }

    // A scan: render the first pages once, at the largest size, then encode
    // them as small as needed to fit the server's cap.
    const canvases: HTMLCanvasElement[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, MAX_PROGRAMME_IMAGES); n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(2, IMAGE_MAX_SIDE / Math.max(base.width, base.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      await page.render({ canvas, viewport }).promise;
      canvases.push(canvas);
      page.cleanup();
    }
    const images = await fitImages(canvases.length, async (i, side, quality) =>
      scaledCanvas(canvases[i], side).toDataURL("image/jpeg", quality),
    );
    if (images.length >= doc.numPages) return { images };
    const forSize = images.length < canvases.length ? " por el tamaño" : "";
    return { images, notice: `Usamos ${images.length} de ${doc.numPages} páginas del PDF${forSize}. ${CHECK_TOPICS}` };
  } finally {
    await doc.destroy().catch(() => undefined);
  }
}
