// Minimal shim for pdf.js to avoid breaking when not bundled.
// For full PDF extraction, replace this file with pdfjs-dist/build/pdf.mjs
// and libs/pdf.worker.js with pdfjs-dist/build/pdf.worker.mjs

export const GlobalWorkerOptions = { workerSrc: "" };

export async function getDocument({ data }) {
  throw new Error("pdf.js is not bundled. Please add pdfjs-dist/build/pdf.mjs and configure workerSrc to libs/pdf.worker.js for full PDF text extraction.");
}