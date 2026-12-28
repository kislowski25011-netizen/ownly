import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getT } from "@/i18n/server";
import type { Database } from "@/types/database";
import { mailDetails, NO_DETAILS } from "./find";
import { matchPictures } from "./pictures";

/** Notes where the shop's pictures lie, for products without a photo. The app loads them afterwards, one by one. */
async function notePictures(db: SupabaseClient<Database>, orderId: string, details: unknown) {
  const { pictures } = mailDetails.catch(NO_DETAILS).parse(details);
  if (pictures.length === 0) return;
  const { data: items } = await db
    .from("order_items")
    .select("id, name, photo_path")
    .eq("order_id", orderId)
    .order("position");
  const links = matchPictures(items ?? [], pictures);
  for (const { id, photo_path } of items ?? []) {
    const link = links.get(id);
    if (!link || photo_path) continue;
    const { error } = await db.from("order_items").update({ photo_link: link }).eq("id", id).is("photo_path", null);
    // An order without photos is complete too, so this never stops the import.
    if (error) console.error("photo link failed", { code: error.code });
  }
}

/**
 * Moves the PDF of an accepted mail to the person's documents and its pictures to the products, then removes the mail. With the rights of the person, so
 * the rules for their own files apply here too. False means that the file is still waiting with the mail.
 */
export async function settleMail(
  db: SupabaseClient<Database>,
  userId: string,
  mailId: string,
  orderId: string,
): Promise<boolean> {
  const { data: mail, error } = await db
    .from("mail_finds")
    .select("kind, file, details, number:details->>orderNumber")
    .eq("id", mailId)
    .maybeSingle();
  if (error) return false;
  if (mail) await notePictures(db, orderId, mail.details);
  if (mail?.file) {
    const t = await getT();
    // bytea arrives as "\x" and two digits per byte.
    const bytes = Buffer.from(mail.file.slice(2), "hex");
    const number = String(mail.number ?? "").slice(0, 80);
    const credit = mail.kind === "refund";
    // The id of the mail makes a second try find the file of the first one.
    const path = `${userId}/${mailId}.pdf`;
    const store = db.storage.from("documents");
    const { error: upload } = await store.upload(path, bytes, { contentType: "application/pdf", upsert: false });
    if (upload && !/exists|duplicate/i.test(upload.message)) {
      console.error("mail file failed", { reason: upload.name });
      return false;
    }
    const { error: document } = await db.from("documents").insert({
      id: mailId,
      title: (credit ? t("Credit note {number}", { number }) : t("Invoice {number}", { number })).trim(),
      kind: credit ? "credit_note" : "invoice",
      order_id: orderId,
      storage_path: path,
      mime_type: "application/pdf",
      size_bytes: bytes.length,
    });
    if (document && document.code !== "23505") {
      await store.remove([path]);
      console.error("mail file failed", { code: document.code });
      return false;
    }
  }
  const { error: removal } = await db.from("mail_finds").delete().eq("id", mailId);
  return !removal;
}
