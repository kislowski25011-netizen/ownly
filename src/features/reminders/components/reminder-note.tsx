import { CalendarPlus } from "lucide-react";
import type { Account } from "@/features/account/context";
import { addDays, type IsoDate } from "@/lib/dates";
import { formatDay } from "@/lib/format";
import { reminderSetup } from "../setup";
import { EmailMe } from "./email-me";

/** Says exactly how a deadline comes back to the person: overview always, email only when it works and is wanted. */
export function ReminderNote({
  account,
  by,
  days,
  calendar,
  sample,
}: {
  account: Account;
  by: IsoDate;
  /** How many days before the date it shows up. */
  days: number;
  calendar?: string;
  sample: boolean;
}) {
  const { t, today, locale } = account;
  const from = addDays(by, -days);
  const mail = !sample && reminderSetup() !== null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
      <p>
        {from > today
          ? t("From {date} it shows up on your overview.", { date: formatDay(from, locale, today) })
          : t("It is on your overview.")}{" "}
        {!sample && (mail ? account.emailReminders && t("You also get one email.") : t("We don't send emails yet."))}
      </p>
      {mail && !account.emailReminders && <EmailMe />}
      {calendar && (
        <a
          href={calendar}
          download
          className="inline-flex min-h-6 items-center gap-1.5 text-ink underline decoration-line underline-offset-4 hover:decoration-current"
        >
          <CalendarPlus aria-hidden className="size-4" />
          {t("Add to calendar")}
        </a>
      )}
    </div>
  );
}
