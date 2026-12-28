import Link from "next/link";
import { notFound } from "next/navigation";
import { getAccount } from "@/features/account/context";
import { getOrder } from "@/features/orders/queries";
import { ReminderNote } from "@/features/reminders/components/reminder-note";
import type { LetterProps } from "@/features/returns/components/letter";
import { ReturnActions, ReturnMenu, ReturnNotes } from "@/features/returns/components/return-actions";
import { DateSource, ReturnFacts } from "@/features/returns/components/return-facts";
import { ReturnHero } from "@/features/returns/components/return-hero";
import { returnLetter } from "@/features/returns/letter-facts";
import { LETTER_PLACE, RETURN_LABELS } from "@/features/returns/lifecycle";
import { getReturn } from "@/features/returns/queries";
import { readReturn, type ReturnSituation } from "@/features/returns/reading";
import { loadShopMail } from "@/features/returns/shop-mail";
import { getT, titled } from "@/i18n/server";
import { formatDateTime, formatDay } from "@/lib/format";
import { uuid } from "@/lib/validation";

export const generateMetadata = titled("Return");

export default async function ReturnPage({ params, searchParams }: PageProps<"/returns/[id]">) {
  const t = await getT();
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const account = await getAccount();
  const record = await getReturn(account, id);
  if (!record) notFound();
  const order = await getOrder(account, record.order.id);
  if (!order) notFound();

  const { today, locale } = account;
  const refund = record.refund ?? { expectedMinor: 0, receivedMinor: 0 };
  const reading = readReturn(record, order, account);
  const situation = reading.situation as ReturnSituation;
  const draft = returnLetter(record, order, account);
  const letter: LetterProps | null = draft && {
    ...draft,
    mail: await loadShopMail(account, order, draft.kind, record.id),
    remember: { id: record.id, about: draft.kind === "withdrawal" ? "withdrawal" : "money" },
  };

  return (
    <div data-desk="" className="min-w-0">
      <ReturnHero
        reading={reading}
        product={record.items.map((i) => i.name).join(", ")}
        shop={record.order.retailer}
        things={order.items.filter((i) => record.items.some((x) => x.id === i.id))}
        noted={record.order.isSample}
        account={account}
      >
        <ReturnActions
          id={record.id}
          situation={situation}
          status={record.status}
          today={today}
          refund={refund}
          paidMinor={order.totalMinor}
          currency={record.order.currency}
          locale={locale}
          letter={letter}
          writeNow={(await searchParams).write === "1"}
        />
      </ReturnHero>
      <div className="mx-auto max-w-[70rem] pt-12 lg:px-10 lg:pt-20 lg:pb-20 2xl:max-w-[76rem]">
        {/* The message to the shop opens here, below the picture. */}
        <div id={LETTER_PLACE} className="scroll-mt-6 not-empty:mb-16" />
        <div className="grid gap-x-16 gap-y-12 lg:grid-cols-2">
          <div className="grid min-w-0 content-start gap-12">
            <div>
              <DateSource reading={reading} order={order} account={account} />
              {situation === "declare" && (
                <p className="mt-3 max-w-prose text-muted">
                  {t(
                    'If the shop has a function called "withdraw from contract here", use that. You get a confirmation. Otherwise send our message.',
                  )}
                </p>
              )}
              {reading.rank === 0 && reading.until && reading.until >= today && (
                <div className="mt-5">
                  <ReminderNote
                    account={account}
                    by={reading.until}
                    days={5}
                    calendar={`/api/calendar?return=${record.id}`}
                    sample={record.order.isSample}
                  />
                </div>
              )}
            </div>
            <ReturnNotes key={record.id} id={record.id} notes={record.notes ?? ""} />
          </div>
          <div className="grid min-w-0 content-start gap-12">
            <ReturnFacts order={order} record={record} reading={reading} account={account} tagged={false} />
            <section>
              <h2 className="text-2xl">{t("History")}</h2>
              <ol className="mt-4 grid gap-2">
                {record.events.map((e) => (
                  <li key={e.id} className="flex justify-between gap-4">
                    <span>{e.to === "initiated" ? t("Return started") : t(RETURN_LABELS[e.to])}</span>
                    <span className="shrink-0 text-muted">
                      {e.on ? formatDay(e.on, locale, today) : formatDateTime(e.at, account.timezone, locale)}
                    </span>
                  </li>
                ))}
              </ol>
              <p className="mt-2 text-sm text-muted">
                {t("Shows the day you entered, or when you recorded the step.")}
              </p>
            </section>
          </div>
        </div>
        <div className="mt-12 flex justify-between gap-4 border-t pt-4">
          <Link href="/returns" className="underline decoration-line underline-offset-4 hover:decoration-current">
            {t("All returns")}
          </Link>
          <ReturnMenu id={record.id} />
        </div>
      </div>
    </div>
  );
}
