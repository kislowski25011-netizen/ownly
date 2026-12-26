import type { Notice } from "@/features/insights/insights";

export type Reminder = { key: string; title: string; detail: string; href: string };

/**
 * Only things with a deadline or money behind them are worth an email. Each one is sent once: the key of a refund
 * leaves out the week, because the app repeats that notice weekly and an inbox should not.
 */
export function selectReminders(notices: Notice[], alreadySent: ReadonlySet<string>): Reminder[] {
  return notices
    .filter(
      (n) =>
        n.kind === "return_deadline" || n.kind === "refund" || (n.kind === "return_to_send" && n.urgency === "high"),
    )
    .map((n) => ({
      key: n.kind === "refund" ? n.key.split(":").slice(0, 2).join(":") : n.key,
      title: n.title,
      detail: n.detail,
      href: n.href,
    }))
    .filter((r) => !alreadySent.has(r.key));
}
