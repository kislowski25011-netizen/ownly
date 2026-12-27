import type { Message } from "@/i18n/translate";

/** The text of a chosen file, or the sentence that says why there is none. Never guesses. */
export async function readFileText(file: Blob): Promise<{ text: string } | { problem: Message }> {
  if (file.type !== "application/pdf" && !(await startsLikePdf(file)))
    return { problem: "Photos can't be read here. The picture is saved with the order, enter the details yourself." };
  try {
    const { readPdfText } = await import("./pdf-text");
    const result = await readPdfText(await file.arrayBuffer());
    if (result.kind === "text") return { text: result.text };
    if (result.kind === "empty")
      return {
        problem:
          "This PDF holds no text, it is probably a scan. Enter the details yourself, the file is saved with the order.",
      };
    if (result.kind === "locked")
      return {
        problem: "This PDF is protected with a password. Enter the details yourself, the file is saved with the order.",
      };
  } catch {
    // The reader itself could not be loaded, for example without a connection.
  }
  return { problem: "This PDF could not be read. Enter the details yourself, the file is saved with the order." };
}

const startsLikePdf = async (file: Blob) => (await file.slice(0, 5).text()) === "%PDF-";
