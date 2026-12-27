import { Zip, ZipDeflate, ZipPassThrough } from "fflate";

export type ArchiveEntry = { name: string; data: Uint8Array; at: Date };

/** Writes a zip while it is being downloaded, so only one file is in memory at a time. */
export function zipStream(entries: AsyncIterable<ArchiveEntry>): ReadableStream<Uint8Array> {
  const iterator = entries[Symbol.asyncIterator]();
  let zip: Zip;
  return new ReadableStream<Uint8Array>({
    start(controller) {
      zip = new Zip((error, chunk, final) => {
        if (error) return controller.error(error);
        controller.enqueue(chunk);
        if (final) controller.close();
      });
    },
    async pull(controller) {
      try {
        const next = await iterator.next();
        if (next.done) return zip.end();
        const { name, data, at } = next.value;
        // Invoices and photos are compressed already.
        const file = name.endsWith(".json") || name.endsWith(".txt") ? new ZipDeflate(name) : new ZipPassThrough(name);
        file.mtime = at;
        zip.add(file);
        file.push(data, true);
      } catch (error) {
        controller.error(error);
      }
    },
    async cancel() {
      await iterator.return?.();
    },
  });
}

const EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/** The record of a product names the same file under photo_path. */
export const photoName = (path: string) => path.slice(path.indexOf("/") + 1);

type NamedDocument = { id: string; title: string; mime_type: string; issued_on: string | null; created_at: string };

/** A readable, unique file name for every document that works on every system. */
export function archiveNames(documents: NamedDocument[]): Map<string, string> {
  const used = new Set<string>();
  const names = new Map<string, string>();
  for (const document of documents) {
    const extension = EXTENSIONS[document.mime_type] ?? "bin";
    const title = document.title
      .replace(/\.(pdf|png|jpe?g|webp)$/i, "")
      .replace(/[\p{Cc}\p{Cf}\\/:*?"<>|]+/gu, " ")
      .replace(/\s+/g, " ")
      .slice(0, 100)
      .replace(/^[.\s]+|[.\s]+$/g, "");
    const base = `${document.issued_on ?? document.created_at.slice(0, 10)} ${title || "document"}`;
    let name = `documents/${base}.${extension}`;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `documents/${base} (${n}).${extension}`;
    used.add(name.toLowerCase());
    names.set(document.id, name);
  }
  return names;
}
