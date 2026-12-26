"use server";

import { revalidatePath } from "next/cache";
import { databaseError, done, fail, type ActionResult } from "@/lib/action-result";
import { requireUser } from "@/lib/supabase/server";
import { reminderSetup, turnOffReminders } from "./setup";
import { readUnsubscribe } from "./token";

export async function setEmailReminders(on: boolean): Promise<ActionResult> {
  const { user, db } = await requireUser();
  if (on === true && !reminderSetup()) return fail("Email is not connected on this server yet.");
  const { error } = await db
    .from("user_preferences")
    .update({ email_reminders: on === true })
    .eq("user_id", user.id);
  if (error) return databaseError(error, "The setting could not be saved. Try again.");
  revalidatePath("/settings");
  return done(undefined);
}

/** Works without signing in. The signed link proves who asked, and it can only switch reminders off. */
export async function unsubscribe(user: string, token: string): Promise<ActionResult> {
  const userId = readUnsubscribe({ u: user, t: token }, process.env.CRON_SECRET);
  if (!userId) return fail("This link does not work.");
  return (await turnOffReminders(userId)) ? done(undefined) : fail("That did not work. Try again later.");
}
