import "server-only";
import { cache } from "react";
import { todayIn } from "@/lib/dates";
import { requireUser } from "@/lib/supabase/server";

/** Everything a page needs to know about the signed-in person. Loaded once per request. */
export const getAccount = cache(async () => {
  const { user, db } = await requireUser();
  const [profile, preferences] = await Promise.all([
    db
      .from("profiles")
      .select("display_name, country, locale, currency, timezone, onboarded_at")
      .eq("id", user.id)
      .single(),
    db.from("user_preferences").select("reminder_days, ai_consent_at, email_reminders").eq("user_id", user.id).single(),
  ]);
  if (profile.error || preferences.error) throw new Error("Could not load the account.");
  return {
    db,
    userId: user.id,
    email: user.email,
    name: profile.data.display_name,
    country: profile.data.country,
    locale: profile.data.locale,
    currency: profile.data.currency,
    timezone: profile.data.timezone,
    onboarded: profile.data.onboarded_at !== null,
    reminderDays: preferences.data.reminder_days,
    aiConsent: preferences.data.ai_consent_at !== null,
    emailReminders: preferences.data.email_reminders,
    today: todayIn(profile.data.timezone),
  };
});

export type Account = Awaited<ReturnType<typeof getAccount>>;
