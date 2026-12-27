import "server-only";
import type { Account } from "@/features/account/context";
import { languageOf } from "@/i18n/config";
import { translator } from "@/i18n/translate";
import { buildNotices } from "@/features/insights/insights";
import { currentOrders } from "@/features/orders/queries";
import { listReturns } from "@/features/returns/queries";
import { todayIn } from "@/lib/dates";
import { formatDay } from "@/lib/format";
import { env } from "@/lib/env";
import type { Mailer } from "@/lib/mail";
import { formatMoney } from "@/lib/money";
import type { ServiceClient } from "@/lib/supabase/service";
import { reminderEmail } from "./email";
import { selectReminders } from "./select";
import { unsubscribeQuery } from "./token";

const PAGE = 200;
const AT_ONCE = 5;
/** A claim older than this belongs to a run that broke off. */
const CLAIM_MS = 60 * 60 * 1000;

/** Emails everyone who asked for it about deadlines and open refunds. Safe to run twice at the same time: nothing is sent again. */
export async function sendReminders(db: ServiceClient, mailer: Pick<Mailer, "send">, secret: string) {
  const result = { checked: 0, sent: 0, failed: 0 };
  for (let last = "00000000-0000-0000-0000-000000000000"; ;) {
    const { data: people, error } = await db
      .from("user_preferences")
      .select("user_id, reminder_days")
      .eq("email_reminders", true)
      .gt("user_id", last)
      .order("user_id")
      .limit(PAGE);
    if (error) throw new Error(`Could not load who wants reminders (${error.code}).`);
    for (let i = 0; i < people.length; i += AT_ONCE) {
      const outcomes = await Promise.allSettled(
        people.slice(i, i + AT_ONCE).map((p) => remindOne(db, mailer, secret, p.user_id, p.reminder_days)),
      );
      for (const outcome of outcomes) {
        result.checked += 1;
        if (outcome.status === "fulfilled") result.sent += outcome.value ? 1 : 0;
        else {
          result.failed += 1;
          // No names, addresses or products in the log.
          console.error("reminder failed", { reason: String(outcome.reason?.code ?? outcome.reason?.name) });
        }
      }
    }
    if (people.length < PAGE) return result;
    last = people[people.length - 1].user_id;
  }
}

async function remindOne(
  db: ServiceClient,
  mailer: Pick<Mailer, "send">,
  secret: string,
  userId: string,
  reminderDays: number,
) {
  const stale = new Date(Date.now() - CLAIM_MS).toISOString();
  const [profile, dismissed, sent] = await Promise.all([
    db.from("profiles").select("display_name, country, locale, currency, timezone").eq("id", userId).single(),
    db.from("dismissed_notices").select("notice_key").eq("user_id", userId),
    db.from("sent_reminders").select("notice_key, pending, sent_at").eq("user_id", userId),
  ]);
  const failed = profile.error ?? dismissed.error ?? sent.error;
  if (failed) throw failed;
  const p = profile.data!;
  const account: Account = {
    db,
    userId,
    email: "",
    name: p.display_name,
    country: p.country,
    locale: p.locale,
    t: translator(languageOf(p.locale)),
    currency: p.currency,
    timezone: p.timezone,
    onboarded: true,
    reminderDays,
    aiConsent: false,
    emailReminders: true,
    today: todayIn(p.timezone),
  };
  const [orders, returns] = await Promise.all([currentOrders(account), listReturns(account)]);
  const hidden = new Set(dismissed.data!.map((d) => d.notice_key));
  const reminders = selectReminders(
    buildNotices({
      today: account.today,
      orders: orders.filter((o) => !o.isSample),
      returns: returns.filter((r) => !r.order.isSample),
      budget: null,
      documentsToReview: [],
      money: (minor, currency) => formatMoney(minor, currency, account.locale),
      day: (date) => formatDay(date, account.locale, account.today),
      t: account.t,
    }).filter((n) => !hidden.has(n.key)),
    new Set(sent.data!.filter((s) => !s.pending || s.sent_at > stale).map((s) => s.notice_key)),
  );
  if (reminders.length === 0) return false;

  const { data: auth, error: authError } = await db.auth.admin.getUserById(userId);
  if (authError) throw authError;
  if (!auth.user.email || !auth.user.email_confirmed_at) return false;

  // Claimed first: if two runs overlap, only one of them gets the row and sends the email.
  const keys = reminders.map((r) => r.key);
  const [fresh, takenOver] = [
    await db
      .from("sent_reminders")
      .upsert(
        keys.map((key) => ({ user_id: userId, notice_key: key, pending: true })),
        { onConflict: "user_id,notice_key", ignoreDuplicates: true },
      )
      .select("notice_key"),
    await db
      .from("sent_reminders")
      .update({ sent_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("pending", true)
      .lt("sent_at", stale)
      .in("notice_key", keys)
      .select("notice_key"),
  ];
  if (fresh.error ?? takenOver.error) throw fresh.error ?? takenOver.error;
  const claimed = [...fresh.data!, ...takenOver.data!];
  const mine = new Set(claimed.map((c) => c.notice_key));
  const ready = reminders.filter((r) => mine.has(r.key));
  if (ready.length === 0) return false;
  try {
    const query = unsubscribeQuery(userId, secret);
    const page = `${env.NEXT_PUBLIC_SITE_URL}/unsubscribe?${query}`;
    await mailer.send({
      to: auth.user.email,
      ...reminderEmail(ready, { t: account.t, siteUrl: env.NEXT_PUBLIC_SITE_URL, unsubscribeUrl: page }),
      unsubscribeUrl: `${env.NEXT_PUBLIC_SITE_URL}/api/reminders/unsubscribe?${query}`,
    });
  } catch (error) {
    // Free the reminders again, so the next run can try.
    await db
      .from("sent_reminders")
      .delete()
      .eq("user_id", userId)
      .in("notice_key", [...mine]);
    throw error;
  }
  const { error: confirmError } = await db
    .from("sent_reminders")
    .update({ pending: false, sent_at: new Date().toISOString() })
    .eq("user_id", userId)
    .in("notice_key", [...mine]);
  // The email is out. Without the confirmation it could go out once more, so this has to be visible.
  if (confirmError) console.error("reminder not confirmed", { code: confirmError.code });
  return true;
}
