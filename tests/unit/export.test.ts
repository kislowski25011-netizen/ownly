import { exportItem, exportOrder } from "@/features/export/records";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { archiveNames, zipStream, type ArchiveEntry } from "@/features/export/archive";

const file = (id: string, title: string, change = {}) => ({
  id,
  title,
  mime_type: "application/pdf",
  issued_on: "2026-12-01",
  created_at: "2026-12-20T09:00:00Z",
  ...change,
});
const read = async (stream: ReadableStream<Uint8Array>) =>
  unzipSync(new Uint8Array(await new Response(stream as ReadableStream<Uint8Array<ArrayBuffer>>).arrayBuffer()));

describe("names in the export", () => {
  it("are readable, unique and safe on every system", () => {
    const names = archiveNames([
      file("a", "Rechnung Müller.pdf"),
      file("b", "rechnung müller"),
      file("c", "../../etc/passwd"),
      file("d", 'a:b*c?"<>|\u0000\u202e', { mime_type: "image/jpeg", issued_on: null }),
      file("e", "..."),
    ]);
    expect([...names.values()]).toEqual([
      "documents/2026-12-01 Rechnung Müller.pdf",
      "documents/2026-12-01 rechnung müller (2).pdf",
      "documents/2026-12-01 etc passwd.pdf",
      "documents/2026-12-20 a b c.jpg",
      "documents/2026-12-01 document.pdf",
    ]);
  });
});

describe("the export archive", () => {
  const at = new Date("2026-12-20T09:00:00Z");
  it("keeps every byte of files and records", async () => {
    const photo = crypto.getRandomValues(new Uint8Array(50_000));
    async function* entries(): AsyncGenerator<ArchiveEntry> {
      yield { name: "documents/Müller.pdf", data: photo, at };
      yield { name: "empty.txt", data: new Uint8Array(), at };
      yield { name: "records.json", data: new TextEncoder().encode('{"shop":"Müller"}'), at };
    }
    const files = await read(zipStream(entries()));
    expect(Object.keys(files)).toEqual(["documents/Müller.pdf", "empty.txt", "records.json"]);
    expect(files["documents/Müller.pdf"]).toEqual(photo);
    expect(strFromU8(files["records.json"]!)).toBe('{"shop":"Müller"}');
  });
  it("breaks off instead of handing over a half archive that looks complete", async () => {
    async function* entries(): AsyncGenerator<ArchiveEntry> {
      yield { name: "a.txt", data: new Uint8Array(10), at };
      throw new Error("storage is gone");
    }
    await expect(read(zipStream(entries()))).rejects.toThrow();
  });
});

describe("records in the export", () => {
  it("leave out what nobody entered", () => {
    expect(exportOrder({ id: "1", ordered_on: "2026-12-25", ordered_on_known: false }).ordered_on).toBeNull();
    expect(exportOrder({ id: "1", ordered_on: "2026-12-20", ordered_on_known: true }).ordered_on).toBe("2026-12-20");
    expect(exportItem({ name: "Cup", unit_price_minor: 0, price_known: false }).unit_price_minor).toBeNull();
    expect(exportItem({ name: "Gift", unit_price_minor: 0, price_known: true }).unit_price_minor).toBe(0);
  });
});
