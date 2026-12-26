import "server-only";
import { getMailer } from "@/lib/mail";
import { createServiceClient } from "@/lib/supabase/service";

/** Everything the job needs, or null while the server is not set up for email. */
export function reminderSetup() {
  const secret = process.env.CRON_SECRET;
  const db = createServiceClient();
  const mailer = getMailer();
  return secret && secret.length >= 16 && db && mailer ? { secret, db, mailer } : null;
}

export async function turnOffReminders(userId: string) {
  const setup = reminderSetup();
  if (!setup) return false;
  const { error } = await setup.db.from("user_preferences").update({ email_reminders: false }).eq("user_id", userId);
  return !error;
}
