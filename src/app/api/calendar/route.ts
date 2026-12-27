import { getAccount } from "@/features/account/context";
import { getOrder } from "@/features/orders/queries";
import { calendarFile, type CalendarEntry } from "@/features/reminders/calendar-file";
import { nextReturnStep } from "@/features/returns/lifecycle";
import { getReturn } from "@/features/returns/queries";
import { daysBetween, type IsoDate } from "@/lib/dates";
import { env } from "@/lib/env";
import { uuid } from "@/lib/validation";

/** One deadline as a calendar file: /api/calendar?order=… or ?return=…. Runs as the signed-in person. */
export async function GET(request: Request) {
  const account = await getAccount();
  const { t } = account;
  const params = new URL(request.url).searchParams;
  const [orderId, returnId] = [params.get("order"), params.get("return")];
  const missing = () => new Response(null, { status: 404 });
  const valid = (id: string | null): id is string => uuid.safeParse(id).success;

  const record = valid(returnId) ? await getReturn(account, returnId) : null;
  const order = record
    ? await getOrder(account, record.order.id)
    : valid(orderId)
      ? await getOrder(account, orderId)
      : null;
  if (!order || (returnId && !record)) return missing();

  const shop = order.retailer.name;
  const link = `${env.NEXT_PUBLIC_SITE_URL}${record ? `/returns/${record.id}` : `/orders/${order.id}`}`;
  let entry: Pick<CalendarEntry, "uid" | "title"> & { on: IsoDate; estimated: boolean };
  if (record) {
    if (record.status !== "initiated") return missing();
    const next = nextReturnStep(record, order.returnWindow, order.withdrawalUntil, account.today);
    if (next.step === "late" || !next.by) return missing();
    entry = {
      uid: `${next.step}-${record.id}@ownly-ai`,
      title:
        next.step === "declare"
          ? t("Tell {shop} that you are withdrawing", { shop })
          : t("Send your return to {shop}", { shop }),
      on: next.by,
      estimated: next.estimated,
    };
  } else {
    const { deadline, estimated } = order.returnWindow;
    if (!deadline || deadline < account.today) return missing();
    entry = {
      uid: `return-window-${order.id}@ownly-ai`,
      title: t("Return window ends: {product}", { product: order.title }),
      on: deadline,
      estimated,
    };
  }
  const file = calendarFile({
    uid: entry.uid,
    title: `${entry.title}${entry.estimated ? ` ${t("(estimated)")}` : ""}`,
    description: [
      shop,
      record ? null : order.returnWindow.explanation,
      t("If the deadline changes in OWNLY AI, this entry does not change with it."),
      link,
    ]
      .filter(Boolean)
      .join("\n"),
    url: link,
    on: entry.on,
    alarmDays: Math.max(0, Math.min(account.reminderDays, daysBetween(account.today, entry.on) - 1)),
  });
  return new Response(file, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="ownly-ai-${entry.on}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
