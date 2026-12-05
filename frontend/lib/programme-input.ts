/**
 * Reading a course programme in the browser before it goes to
 * `/api/import-programme`: text and CSV files as text, photos downscaled,
 * PDFs as their text, or (when the pages have little or no text, as in a
 * scan) the first four pages rendered as downscaled images. PDF.js is loaded
 * only when a PDF is chosen.
 */

import { photoToDataUrl } from "@/lib/image-downscale";
import { MAX_PROGRAMME_IMAGES, MAX_PROGRAMME_TEXT } from "@/lib/materia-types";

export type ProgrammeInput = { text: string } | { images: string[] };
export type ProgrammeKind = "text" | "csv" | "pdf" | "image";

/** Longest side of a photo or rendered page: four of them stay well under the ~4 MB body limit. */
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

function cleanText(text: string): string {
  const trimmed = text.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!trimmed) throw new Error("El archivo está vacío.");
  return trimmed.slice(0, MAX_PROGRAMME_TEXT);
}

/**
 * Read one programme file. Text and CSV come back as text; a photo as one
 * downscaled JPEG; a PDF as its text, or as up to four page images when it
 * is scanned. Excel files are refused with {@link EXCEL_MESSAGE}.
 */
export async function readProgrammeFile(file: File): Promise<ProgrammeInput> {
  if (isSpreadsheet(file)) throw new Error(EXCEL_MESSAGE);
  const kind = programmeKind(file);
  if (kind === "text" || kind === "csv") return { text: cleanText(await file.text()) };
  if (kind === "image") return { images: [await photoToDataUrl(file, IMAGE_MAX_SIDE, IMAGE_QUALITY)] };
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

async function readPdf(file: File): Promise<ProgrammeInput> {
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
    if (letters >= MIN_TEXT_PER_PAGE * pages) return { text: cleanText(texts.join("\n\n")) };

    // A scan: send the first pages as images instead.
    const images: string[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, MAX_PROGRAMME_IMAGES); n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(2, IMAGE_MAX_SIDE / Math.max(base.width, base.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      await page.render({ canvas, viewport }).promise;
      images.push(canvas.toDataURL("image/jpeg", IMAGE_QUALITY));
      page.cleanup();
    }
    return { images };
  } finally {
    void doc.destroy();
  }
}
