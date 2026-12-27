"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAccount } from "@/features/account/context";
import { databaseError, done, fail, invalid, type ActionResult } from "@/lib/action-result";
import { getAiProvider } from "@/lib/ai";
import { takeAiCall } from "@/lib/ai/limits";
import { requireUser } from "@/lib/supabase/server";
import { uuid } from "@/lib/validation";
import { EXTRACTION_INSTRUCTIONS, extractionSchema, normalizeExtraction } from "./extraction";
import { ACCEPTED_TYPES, detectFileType, DOCUMENT_KINDS, MAX_FILE_BYTES, type AcceptedType } from "./kinds";

export async function uploadDocument(form: FormData): Promise<ActionResult<{ id: string }>> {
  const { user, db } = await requireUser();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("Choose a file.");
  if (file.size > MAX_FILE_BYTES) return fail("This file is larger than 10 MB.");
  const meta = z
    .object({ kind: z.enum(DOCUMENT_KINDS).default("invoice"), orderId: uuid.optional() })
    .safeParse({ kind: form.get("kind") || undefined, orderId: form.get("orderId") || undefined });
  if (!meta.success) return invalid(meta.error);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectFileType(bytes);
  if (!type) return fail("This file type is not supported. Use PDF, PNG, JPG or WebP.");
  const { data: allowed } = await db.rpc("consume_rate_limit", { p_bucket: "upload" });
  if (!allowed) return fail("You have uploaded a lot in the last hour. Try again later.");

  const id = crypto.randomUUID();
  // The original name is kept as a title only. The path never contains user input.
  const path = `${user.id}/${id}.${ACCEPTED_TYPES[type]}`;
  const { error: uploadError } = await db.storage.from("documents").upload(path, bytes, { contentType: type });
  if (uploadError) return fail("The file could not be uploaded. Try again.");
  const title =
    file.name
      .replace(/\.[^.]+$/, "")
      .replace(/[\u0000-\u001f]/g, "")
      .trim()
      .slice(0, 160) || "Document";
  const { error } = await db.from("documents").insert({
    id,
    title,
    kind: meta.data.kind,
    order_id: meta.data.orderId ?? null,
    storage_path: path,
    mime_type: type,
    size_bytes: bytes.length,
  });
  if (error) {
    await db.storage.from("documents").remove([path]);
    return databaseError(error, "The document could not be saved. Try again.");
  }
  revalidatePath("/", "layout");
  return done({ id });
}

const updateInput = z.object({
  id: uuid,
  title: z.string().trim().min(1, "Give the document a name.").max(160),
  kind: z.enum(DOCUMENT_KINDS),
  orderId: z.union([z.literal(""), uuid]).transform((v) => v || null),
  itemId: z.union([z.literal(""), uuid]).transform((v) => v || null),
});

export async function updateDocument(input: z.input<typeof updateInput>): Promise<ActionResult> {
  const { db } = await requireUser();
  const parsed = updateInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  const { error } = await db
    .from("documents")
    .update({ title: d.title, kind: d.kind, order_id: d.orderId, order_item_id: d.orderId ? d.itemId : null })
    .eq("id", d.id);
  if (error) return databaseError(error, "The document could not be saved. Try again.");
  revalidatePath("/", "layout");
  return done(undefined);
}

export async function deleteDocument(id: string): Promise<ActionResult> {
  const { db } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("This record no longer exists.");
  const { data } = await db.from("documents").select("storage_path").eq("id", id).maybeSingle();
  if (!data) return fail("This record no longer exists.");
  const { error: storageError } = await db.storage.from("documents").remove([data.storage_path]);
  if (storageError) return fail("The file could not be deleted. Try again.");
  const { error } = await db.from("documents").delete().eq("id", id);
  if (error) return databaseError(error, "The document could not be deleted. Try again.");
  revalidatePath("/", "layout");
  redirect("/documents");
}

/** Sends one file to the AI provider after consent. The result is stored as a suggestion, never as an order. */
export async function readDocument(id: string): Promise<ActionResult> {
  const account = await getAccount();
  if (!uuid.safeParse(id).success) return fail("This record no longer exists.");
  const provider = getAiProvider();
  if (!provider) return fail("Documents can't be read automatically yet.");
  if (!account.aiConsent) return fail("Allow AI processing in Settings first.");
  const { data: doc } = await account.db.from("documents").select("storage_path, mime_type").eq("id", id).maybeSingle();
  if (!doc) return fail("This record no longer exists.");
  const { data: allowed } = await account.db.rpc("consume_rate_limit", { p_bucket: "extraction" });
  if (!allowed) return fail("You have read a lot of documents in the last hour. Try again later.");
  const { data: blob } = await account.db.storage.from("documents").download(doc.storage_path);
  if (!blob) return fail("The file could not be opened. Try again.");
  if ((await takeAiCall(account.db)) !== "ok")
    return fail("Today's limit for AI is reached. Enter the details yourself, or try again tomorrow.");

  try {
    const { data, usage } = await provider.extract({
      instructions: EXTRACTION_INSTRUCTIONS,
      schema: extractionSchema,
      file: { bytes: new Uint8Array(await blob.arrayBuffer()), mimeType: doc.mime_type as AcceptedType },
    });
    await account.db.from("ai_usage").insert({
      feature: "extraction",
      model: provider.model,
      input_tokens: usage.inputTokens,
      output_tokens: usage.outputTokens,
    });
    if (!data) throw new Error("no usable output");
    const { error } = await account.db
      .from("documents")
      .update({ extraction_status: "extracted", extracted: normalizeExtraction(data, account.currency, account.today) })
      .eq("id", id);
    if (error) throw new Error(error.code);
  } catch (error) {
    console.error("extraction failed", { reason: error instanceof Error ? error.name : "unknown" });
    await account.db.from("documents").update({ extraction_status: "failed" }).eq("id", id);
    revalidatePath(`/documents/${id}`);
    return fail("The document could not be read. You can still enter the details yourself.");
  }
  revalidatePath("/", "layout");
  return done(undefined);
}
