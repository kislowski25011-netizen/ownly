import "server-only";
import { readPages } from "@/features/capture/pdf-pages";

/** The largest file that is kept. The database checks the same. */
export const MAX_FILE = 400_000;
export type MailFile = { bytes: Buffer; text: string };

/**
 * The text of the PDFs in a mail, read here on the server and without AI. A PDF that cannot be read is left out,
 * because nothing would say what it is.
 */
export async function readFiles(files: Buffer[]): Promise<MailFile[]> {
  const usable = files.filter((f) => f.length <= MAX_FILE && f.subarray(0, 5).toString("latin1") === "%PDF-");
  if (usable.length === 0) return [];
  // With the worker in place the library runs in this process instead of looking for a file that is not there.
  const holder = globalThis as { pdfjsWorker?: unknown };
  holder.pdfjsWorker ??= await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs");
  const pdf = await import("pdfjs-dist/legacy/build/pdf.min.mjs");
  const read: MailFile[] = [];
  for (const bytes of usable.slice(0, 5)) {
    const result = await readPages(pdf, new Uint8Array(bytes));
    if (result.kind === "text") read.push({ bytes, text: result.text });
  }
  return read;
}
