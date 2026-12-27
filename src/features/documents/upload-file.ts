import type { Message } from "@/i18n/translate";
import { fail, type ActionResult } from "@/lib/action-result";
import { finishUpload, prepareUpload } from "./actions";
import { detectFileType, MAX_FILE_BYTES, type AcceptedType, type DocumentKind } from "./kinds";

/** What can be said about a file before anything is sent. The server checks all of it again. */
export async function checkFile(file: File): Promise<{ type: AcceptedType } | { error: Message }> {
  if (file.size === 0) return { error: "This file is empty." };
  if (file.size > MAX_FILE_BYTES) return { error: "This file is larger than 10 MB." };
  const type = detectFileType(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  return type ? { type } : { error: "This file type is not supported. Use PDF, PNG, JPG or WebP." };
}

/** Sends a file straight to storage and turns it into a document. Runs in the browser. */
export async function uploadFile(
  file: File,
  target: { kind: DocumentKind; orderId?: string },
): Promise<ActionResult<{ id: string }>> {
  const checked = await checkFile(file);
  if ("error" in checked) return fail(checked.error);
  const place = await prepareUpload({ type: checked.type, size: file.size });
  if (!place.ok) return place;
  const sent = await fetch(place.data.url, {
    method: "PUT",
    headers: { "Content-Type": checked.type },
    body: file,
  }).catch(() => null);
  if (!sent?.ok) return fail("The file could not be uploaded. Check your connection and try again.");
  return finishUpload({ path: place.data.path, name: file.name, ...target });
}
