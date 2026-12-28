import { readPages, type PdfText } from "./pdf-pages";

/**
 * Reads the text inside a PDF in the browser. The library is loaded on first use, its worker comes from our own
 * address, and nothing leaves the device. The legacy build also runs on phones that are a few years old.
 */
export async function readPdfText(data: ArrayBuffer): Promise<PdfText> {
  const pdf = await import("pdfjs-dist/legacy/build/pdf.min.mjs");
  pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  return readPages(pdf, new Uint8Array(data));
}
