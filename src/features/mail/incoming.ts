import "server-only";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { getShopAddresses } from "@/features/marketing/shop-queries";
import { todayIn } from "@/lib/dates";
import { env } from "@/lib/env";
import type { Database, Json } from "@/types/database";
import type { PostedMail } from "./posted";
import { readFiles } from "./pdf";
import { readMail } from "./read";

/** Reads a mail and hands on only the facts. Returns the one word the database answers with, or null when it failed. */
export async function takeIn({ mail, id, files }: PostedMail, code: string): Promise<string | null> {
  const today = todayIn("Europe/Berlin");
  const read = await readFiles(files);
  const find = readMail(
    { ...mail, files: read.map((f) => f.text) },
    { shops: await getShopAddresses(), today, currency: "EUR" },
  );
  // One-way, so a mail that arrives twice is noticed without keeping anything of it.
  const fingerprint = createHash("sha256")
    .update(id || JSON.stringify([mail.from, mail.subject, mail.plain, mail.html]))
    .digest("hex");
  // The rights of a visitor are enough: the code in the address is what lets the database add a row.
  const db = createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.rpc("receive_mail", {
    p_code: code,
    // The generated types leave out that a dropped mail has neither kind nor sender.
    p_kind: (find?.kind ?? null) as string,
    p_sender: (find?.sender ?? null) as string,
    p_details: (find?.details ?? {}) as Json,
    p_fingerprint: fingerprint,
    // Only the invoice or the credit note. Terms and other attachments are forgotten with the mail.
    p_file: find?.file == null ? undefined : read[find.file]?.bytes.toString("base64"),
  });
  if (error) console.error("mail import failed", { code: error.code });
  return error ? null : data;
}
