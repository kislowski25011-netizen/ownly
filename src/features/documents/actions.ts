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

type Db = Awaited<ReturnType<typeof requireUser>>["db"];
const BUCKET = "documents";
const ABANDONED_AFTER = 24 * 60 * 60 * 1000;
const TYPES = Object.keys(ACCEPTED_TYPES) as [AcceptedType, ...AcceptedType[]];

const announced = z.object({
  type: z.enum(TYPES),
  size: z.number().int().min(1).max(MAX_FILE_BYTES),
});

/**
 * Step one of an upload. The file itself goes from the browser straight to storage, because hosting platforms cut
 * request bodies far below 10 MB. The address works once, for this one file name, which contains nothing the person typed.
 */
export async function prepareUpload(
  input: z.input<typeof announced>,
): Promise<ActionResult<{ path: string; url: string }>> {
  const { user, db } = await requireUser();
  if (typeof input?.size === "number" && input.size > MAX_FILE_BYTES) return fail("This file is larger than 10 MB.");
  const parsed = announced.safeParse(input);
  if (!parsed.success) return fail("This file type is not supported. Use PDF, PNG, JPG or WebP.");
  const { data: allowed } = await db.rpc("consume_rate_limit", { p_bucket: "upload" });
  if (!allowed) return fail("You have uploaded a lot in the last hour. Try again later.");
  await removeAbandoned(db, user.id);

  const path = `${user.id}/${crypto.randomUUID()}.${ACCEPTED_TYPES[parsed.data.type]}`;
  const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error) {
    // The only rule that refuses an own path is the limit per account.
    if (/row-level security|unauthorized/i.test(error.message))
      return fail("Your storage is full. Delete documents you no longer need.");
    console.error("upload address failed", { reason: error.name });
    return fail("The file could not be uploaded. Try again.");
  }
  return done({ path, url: data.signedUrl });
}

/** Files whose upload was never finished belong to no document and would stay for ever. */
async function removeAbandoned(db: Db, userId: string) {
  const { data: files } = await db.storage
    .from(BUCKET)
    .list(userId, { limit: 1000, sortBy: { column: "created_at", order: "asc" } });
  const old = (files ?? []).filter((f) => f.created_at && Date.now() - Date.parse(f.created_at) > ABANDONED_AFTER);
  if (old.length === 0) return;
  const { data: known, error } = await db.from("documents").select("storage_path").limit(1000);
  if (error) return;
  const used = new Set(known.map((d) => d.storage_path));
  const lost = old.map((f) => `${userId}/${f.name}`).filter((path) => !used.has(path));
  if (lost.length > 0) await db.storage.from(BUCKET).remove(lost);
}

const uploaded = z.object({
  path: z.string().max(120),
  name: z.string().max(400),
  kind: z.enum(DOCUMENT_KINDS).default("invoice"),
  orderId: uuid.optional(),
});

/** Step two. Nothing the browser said about the file is believed: size and type are read from the stored bytes. */
export async function finishUpload(input: z.input<typeof uploaded>): Promise<ActionResult<{ id: string }>> {
  const { user, db } = await requireUser();
  const parsed = uploaded.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { path, name, kind, orderId } = parsed.data;
  const [folder, file, extra] = path.split("/");
  const [id, extension] = (file ?? "").split(".");
  if (folder !== user.id || extra !== undefined || !uuid.safeParse(id).success || file !== `${id}.${extension}`)
    return fail("The file could not be uploaded. Try again.");

  // A repeated last step, after its first answer was lost.
  const { data: existing } = await db.from("documents").select("id").eq("storage_path", path).maybeSingle();
  if (existing) return done({ id: existing.id });

  const storage = db.storage.from(BUCKET);
  const refuse = async (reason: Parameters<typeof fail>[0]) => {
    await storage.remove([path]);
    return fail(reason);
  };
  const { data: info } = await storage.info(path);
  if (!info?.size) return fail("The file could not be uploaded. Try again.");
  if (info.size > MAX_FILE_BYTES) return refuse("This file is larger than 10 MB.");
  const start = await firstBytes(db, path);
  if (start.length === 0) return fail("The file could not be uploaded. Try again.");
  const type = detectFileType(start);
  if (!type || ACCEPTED_TYPES[type] !== extension)
    return refuse("This file type is not supported. Use PDF, PNG, JPG or WebP.");

  // The original name is kept as a title only.
  const title =
    name
      .replace(/\.[^.]+$/, "")
      .replace(/[\u0000-\u001f]/g, "")
      .trim()
      .slice(0, 160) || "Document";
  const { error } = await db.from("documents").insert({
    id,
    title,
    kind,
    order_id: orderId ?? null,
    storage_path: path,
    mime_type: type,
    size_bytes: info.size,
  });
  // The same last step arrived twice at once and the other one was faster. Its file must stay.
  if (error?.code === "23505") return done({ id: id! });
  if (error) {
    await storage.remove([path]);
    return databaseError(error, "The document could not be saved. Try again.");
  }
  revalidatePath("/", "layout");
  return done({ id: id! });
}

async function firstBytes(db: Db, path: string) {
  const { data } = await db.storage.from(BUCKET).createSignedUrl(path, 30);
  if (!data) return new Uint8Array();
  // Ended by the controller and not by cancelling the reader: React and Next.js may hold a second copy of the answer,
  // and cancelling one of two copies waits for the other for ever.
  const request = new AbortController();
  const timeout = setTimeout(() => request.abort(), 10_000);
  try {
    const response = await fetch(data.signedUrl, {
      headers: { Range: "bytes=0-15" },
      cache: "no-store",
      signal: request.signal,
    });
    if (!response.ok || !response.body) return new Uint8Array();
    // A storage that ignores the range would send the whole file, so only the first piece is read.
    const { value } = await response.body.getReader().read();
    return value?.slice(0, 16) ?? new Uint8Array();
  } catch {
    return new Uint8Array();
  } finally {
    clearTimeout(timeout);
    request.abort();
  }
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
