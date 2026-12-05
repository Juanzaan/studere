/**
 * PDF.js worker entry. Bundled by Next as its own worker chunk through
 * `new Worker(new URL("./pdf-worker.ts", import.meta.url))` in
 * `lib/programme-input.ts`, so it loads only when a PDF is read.
 */
import "pdfjs-dist/legacy/build/pdf.worker.min.mjs";
