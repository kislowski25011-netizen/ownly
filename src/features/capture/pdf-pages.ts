/** The pages that can hold an order. Terms and conditions behind them are not read. */
const MAX_PAGES = 8;

export type PdfText = { kind: "text"; text: string } | { kind: "empty" } | { kind: "locked" } | { kind: "broken" };

export type Piece = { text: string; x: number; y: number; width: number; height: number };

/** Pieces of text with a place on the page become lines. A wide gap between two pieces is a new column. */
export function piecesToLines(pieces: Piece[]): string[] {
  const rows: Piece[][] = [];
  for (const piece of [...pieces].filter((p) => p.text.trim()).sort((a, b) => b.y - a.y)) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0]!.y - piece.y) <= Math.max(2, piece.height * 0.4)) row.push(piece);
    else rows.push([piece]);
  }
  return rows.map((row) => {
    let line = "";
    let end: number | null = null;
    for (const p of row.sort((a, b) => a.x - b.x)) {
      const gap = end === null ? 0 : p.x - end;
      if (end !== null) line += gap > p.height * 1.2 ? "\t" : gap > p.height * 0.15 ? " " : "";
      line += p.text;
      end = p.x + p.width;
    }
    return line;
  });
}

type Pdf = Pick<typeof import("pdfjs-dist"), "getDocument">;

/** The same reading in the browser and on our server. Only the way the library is loaded differs. */
export async function readPages(pdf: Pdf, data: Uint8Array): Promise<PdfText> {
  const task = pdf.getDocument({
    data,
    // Only text is wanted: no fonts, no pictures, no WebAssembly.
    disableFontFace: true,
    useSystemFonts: false,
    useWasm: false,
    useWorkerFetch: false,
    verbosity: 0,
  });
  try {
    const document = await task.promise;
    const lines: string[] = [];
    for (let n = 1; n <= Math.min(document.numPages, MAX_PAGES); n++) {
      const { items } = await (await document.getPage(n)).getTextContent();
      lines.push(
        ...piecesToLines(
          items.flatMap((i) =>
            "str" in i
              ? [{ text: i.str, x: i.transform[4], y: i.transform[5], width: i.width, height: i.height || 10 }]
              : [],
          ),
        ),
      );
    }
    const text = lines.join("\n");
    // A scan may carry a page number or a stamp, but no words.
    return (text.match(/\p{L}/gu)?.length ?? 0) < 20 ? { kind: "empty" } : { kind: "text", text };
  } catch (error) {
    return { kind: error instanceof Error && error.name === "PasswordException" ? "locked" : "broken" };
  } finally {
    await task.destroy().catch(() => undefined);
  }
}
