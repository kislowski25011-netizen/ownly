"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isLanguage, type Language } from "@/i18n/config";
import { getLanguage, getT, rememberLanguage } from "@/i18n/server";
import { databaseError, done, fail, invalid, type ActionResult } from "@/lib/action-result";
import { requireUser } from "@/lib/supabase/server";
import { CURRENCIES } from "@/lib/money";

const profileInput = z.object({
  displayName: z
    .string()
    .trim()
    .max(80)
    .transform((v) => v || null),
  country: z.string().regex(/^[A-Z]{2}$/),
  currency: z.enum(CURRENCIES),
  timezone: z
    .string()
    .max(64)
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, "Choose a time zone."),
  reminderDays: z.number().int().min(1).max(30),
});

export async function saveProfile(
  input: z.input<typeof profileInput>,
  finishOnboarding = false,
): Promise<ActionResult> {
  const { user, db } = await requireUser();
  const parsed = profileInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const p = parsed.data;
  const { error } = await db
    .from("profiles")
    .update({
      display_name: p.displayName,
      country: p.country,
      locale: `${await getLanguage()}-${p.country}`,
      currency: p.currency,
      timezone: p.timezone,
      ...(finishOnboarding ? { onboarded_at: new Date().toISOString() } : {}),
    })
    .eq("id", user.id);
  const { error: prefError } = await db
    .from("user_preferences")
    .update({ reminder_days: p.reminderDays })
    .eq("user_id", user.id);
  if (error || prefError) return databaseError(error ?? prefError!, "Your settings could not be saved. Try again.");
  revalidatePath("/", "layout");
  return done(undefined);
}

/** Saved for the pages in a cookie and for emails in the profile. */
export async function setLanguage(language: Language): Promise<ActionResult> {
  const { user, db } = await requireUser();
  if (!isLanguage(language)) return fail("The setting could not be saved. Try again.");
  const { data, error: readError } = await db.from("profiles").select("country").eq("id", user.id).single();
  if (readError) return databaseError(readError, "The setting could not be saved. Try again.");
  const { error } = await db
    .from("profiles")
    .update({ locale: `${language}-${data.country}` })
    .eq("id", user.id);
  if (error) return databaseError(error, "The setting could not be saved. Try again.");
  // Mails about the account itself are sent by Supabase, which only knows this copy.
  await db.auth.updateUser({ data: { language } });
  await rememberLanguage(language);
  revalidatePath("/", "layout");
  return done(undefined);
}

export async function setAiConsent(allowed: boolean): Promise<ActionResult> {
  const { user, db } = await requireUser();
  const { error } = await db
    .from("user_preferences")
    .update({ ai_consent_at: allowed ? new Date().toISOString() : null })
    .eq("user_id", user.id);
  if (error) return databaseError(error, "The setting could not be saved. Try again.");
  revalidatePath("/", "layout");
  return done(undefined);
}

export async function dismissNotice(key: string): Promise<ActionResult> {
  const { db } = await requireUser();
  const parsed = z.string().min(1).max(160).safeParse(key);
  if (!parsed.success) return fail("This notice no longer exists.");
  const { error } = await db
    .from("dismissed_notices")
    .upsert({ notice_key: parsed.data }, { onConflict: "user_id,notice_key", ignoreDuplicates: true });
  if (error) return databaseError(error, "The notice could not be dismissed.");
  revalidatePath("/overview");
  return done(undefined);
}

const FILES_PER_ROUND = 100;
const MAX_ROUNDS = 50;

/** Every file in the person's folder, also those without a document. False when something is left. */
async function removeFiles(db: Awaited<ReturnType<typeof requireUser>>["db"]) {
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const { data: paths, error } = await db.rpc("my_file_paths", { p_limit: FILES_PER_ROUND });
    if (error) return false;
    if (paths.length === 0) return true;
    const { data: removed, error: storageError } = await db.storage.from("documents").remove(paths);
    // Without progress the next round would find the same files again.
    if (storageError || removed.length === 0) return false;
  }
  return false;
}

/**
 * Files first, then the account, and every row goes with it. The database refuses the second step while a file is left,
 * so a failure at any point leaves an account that can try again.
 */
export async function deleteAccount(confirmation: string): Promise<ActionResult> {
  const { db } = await requireUser();
  const word = (await getT())("DELETE");
  if (confirmation.trim() !== word) return fail("Type {word} to confirm", { values: { word } });
  if (!(await removeFiles(db)))
    return fail("Not all of your files could be removed, so your account is still there. Try again.");
  const { error } = await db.rpc("delete_my_account");
  if (error) return databaseError(error, "Your account could not be deleted. Your files are already gone. Try again.");
  // An upload that was still running could have stored a file in between. The session is good enough to remove it.
  await removeFiles(db);
  await db.auth.signOut({ scope: "local" });
  redirect("/login?notice=account-deleted");
}
