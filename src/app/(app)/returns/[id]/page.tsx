import { getT, titled } from "@/i18n/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SampleTag } from "@/components/ui/feedback";
import { Lifeline } from "@/components/ui/lifeline";
import { Facts, PageHeader, Section } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { AnswerHeading } from "@/features/orders/components/answer-heading";
import { ReminderNote } from "@/features/reminders/components/reminder-note";
import { buildLifeline } from "@/features/orders/lifeline";
import { getOrder } from "@/features/orders/queries";
import {
  ReturnActions,
  ReturnMenu,
  ReturnNotes,
  type ReturnSituation,
} from "@/features/returns/components/return-actions";
import { Steps, type StepLine } from "@/features/returns/components/steps";
import type { LetterProps } from "@/features/returns/components/letter";
import { quotesTheLaw, refundLetter, suggestedReplyBy } from "@/features/returns/letters";
import { nextReturnStep, RETURN_LABELS } from "@/features/returns/lifecycle";
import { getReturn } from "@/features/returns/queries";
import { moneyState, openAmount, REFUND_CHECK_DAYS } from "@/features/returns/refund";
import { addDays, daysBetween } from "@/lib/dates";
import { formatDateTime, formatDay, formatWeekday } from "@/lib/format";
import { formatMoney } from "@/lib/money";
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
  const money = (minor: number) => formatMoney(minor, record.order.currency, locale);
  const day = (d: string) => formatDay(d, locale, today);
  const refund = record.refund ?? { status: "pending", expectedMinor: 0, receivedMinor: 0, receivedOn: null };
  const missing = refund.expectedMinor - refund.receivedMinor;
  const shop = record.order.retailer;

  const next =
    record.status === "initiated" ? nextReturnStep(record, order.returnWindow, order.withdrawalUntil, today) : null;
  const waiting = moneyState(record, today);
  const situation: ReturnSituation =
    next !== null
      ? next.step === "declare"
        ? "declare"
        : "send"
      : waiting !== "none"
        ? waiting
        : (record.status as "refunded" | "rejected" | "closed");
  const estimated = next?.estimated ? ` ${t("(estimated)")}` : "";
  const inTime =
    record.declaredOn !== null && order.withdrawalUntil !== null && record.declaredOn <= order.withdrawalUntil;
  const lawOfRefunds = inTime
    ? t(
        "After you withdraw, the shop usually has to refund within 14 days but may wait for the goods or proof of sending.",
      )
    : "";
  const sentAgo = record.shippedOn ? daysBetween(record.shippedOn, today) : null;

  /** One sentence for where the return stands, and why. */
  const answer: { title: string; reason: string } = (() => {
    if (next?.step === "declare")
      return {
        title: t("Tell the shop by {date} that you are withdrawing.", { date: formatWeekday(next.by, locale, today) }),
        reason: t(
          "The date is estimated. Just sending it back is not enough. After that you have 14 days to post the parcel.",
        ),
      };
    if (next?.step === "late")
      return {
        title: t("The return has not been sent."),
        reason: t("The return window ended on {date}. Ask the shop whether it still accepts the return.", {
          date: `${day(next.ended)}${estimated}`,
        }),
      };
    if (next)
      return {
        title: next.by
          ? t("Send it back by {date}.", { date: formatWeekday(next.by, locale, today) })
          : t("The return has not been sent."),
        reason: next.declared
          ? t("You told the shop on {date}. From then on you have 14 days to post the parcel.", {
              date: day(record.declaredOn!),
            })
          : `${next.estimated && next.by ? `${t("The date is estimated.")} ` : ""}${t("Register the return with the shop first.")}`,
      };
    switch (situation) {
      case "short":
        return {
          title: t("{amount} still missing.", { amount: money(missing) }),
          reason: refund.receivedOn
            ? t("{received} of {expected} arrived on {date}.", {
                received: money(refund.receivedMinor),
                expected: money(refund.expectedMinor),
                date: day(refund.receivedOn),
              })
            : "",
        };
      case "asked":
        return {
          title: t("{amount} still missing.", { amount: money(missing) }),
          reason: t("You asked the shop on {date}. If nothing arrives by {next}, we remind you on your overview.", {
            date: day(record.askedOn!),
            next: day(addDays(record.askedOn!, REFUND_CHECK_DAYS + 1)),
          }),
        };
      case "late":
        return {
          title: t("{amount} still missing.", { amount: money(missing) }),
          reason: [
            record.askedOn
              ? t("You asked the shop on {date}. A second message with a date can help.", { date: day(record.askedOn) })
              : t.count(sentAgo ?? 0, "Sent back 1 day ago.", "Sent back {n} days ago."),
            lawOfRefunds || t("It is reasonable to ask the shop now."),
          ].join(" "),
        };
      case "waiting":
        return {
          title: t("{amount} still to come back.", { amount: money(missing) }),
          reason: [
            record.shippedOn &&
              t("Sent back on {date}. If nothing arrives by {next}, we remind you on your overview.", {
                date: day(record.shippedOn),
                next: day(addDays(record.shippedOn, REFUND_CHECK_DAYS + 1)),
              }),
            lawOfRefunds,
          ]
            .filter(Boolean)
            .join(" "),
        };
      case "refunded":
        return {
          title: refund.receivedOn
            ? t("{amount} arrived on {date}.", { amount: money(refund.receivedMinor), date: day(refund.receivedOn) })
            : t("{amount} arrived.", { amount: money(refund.receivedMinor) }),
          reason:
            missing > 0
              ? t("That is {amount} less than expected.", { amount: money(missing) })
              : t("This return is done."),
        };
      case "rejected":
        return {
          title: t("The shop rejected this return."),
          reason: t(
            "The shop did not accept this return. A consumer advice centre (Verbraucherzentrale in Germany) can tell you whether that is justified.",
          ),
        };
      default:
        return {
          title: t("This return is closed."),
          reason:
            refund.receivedMinor > 0
              ? t("{amount} arrived.", { amount: money(refund.receivedMinor) })
              : t("Closed without a recorded refund."),
        };
    }
  })();

  const letterKind = situation === "declare" ? "withdrawal" : situation === "refunded" ? null : refundLetter(record);
  const letter: LetterProps | null = letterKind && {
    kind: letterKind,
    language: ["DE", "AT", "CH"].includes(account.country) ? ("de" as const) : ("en" as const),
    today,
    remember: { id: record.id, about: letterKind === "withdrawal" ? ("withdrawal" as const) : ("money" as const) },
    facts: {
      products: record.items,
      currency: record.order.currency,
      orderNumber: record.order.number,
      orderedOn: order.orderedOnKnown ? order.orderedOn : null,
      deliveredOn: order.deliveredOn,
      declaredOn: record.declaredOn,
      sentOn: record.shippedOn,
      askedOn: record.askedOn,
      receivedOn: refund.receivedOn,
      expectedMinor: refund.expectedMinor,
      receivedMinor: refund.receivedMinor,
      parcel: [record.carrier === "Other" ? null : record.carrier, record.trackingNumber].filter(Boolean).join(" "),
      replyBy: suggestedReplyBy(today, account.country),
      name: account.name,
      law: quotesTheLaw({
        country: account.country,
        declaredOn: record.declaredOn,
        sentOn: record.shippedOn,
        withdrawalUntil: order.withdrawalUntil,
        today,
      }),
    },
  };

  const over = record.status === "closed" || record.status === "rejected";
  const sent = record.status !== "initiated";
  const moneyThere = record.status === "refunded";
  const at = record.receivedOn !== null || record.status === "received";
  const steps: StepLine[] = [
    ...(record.declaredOn || next?.step === "declare"
      ? [
          {
            label: t("Told the shop"),
            detail: record.declaredOn ? day(record.declaredOn) : t("Open||not finished"),
            state: record.declaredOn ? ("done" as const) : ("now" as const),
          },
        ]
      : []),
    {
      label: t("Sent back"),
      detail: record.shippedOn ? day(record.shippedOn) : over ? t("Not sent") : t("Open||not finished"),
      state: sent && record.shippedOn ? "done" : next?.step === "declare" || over ? "later" : "now",
    },
    {
      label: t("Received by shop"),
      detail: record.receivedOn ? day(record.receivedOn) : t("Not entered"),
      state: at ? "done" : "later",
    },
    {
      label: t("Money arrived"),
      detail:
        refund.receivedMinor > 0
          ? [
              money(refund.receivedMinor),
              refund.receivedOn && day(refund.receivedOn),
              !moneyThere && !over && missing > 0 && t("{amount} still missing", { amount: money(missing) }),
            ]
              .filter(Boolean)
              .join(", ")
          : over
            ? t("Nothing expected")
            : t("{amount} expected", { amount: money(refund.expectedMinor) }),
      state: moneyThere ? "done" : sent && !over ? "now" : "later",
    },
  ];

  return (
    <>
      <PageHeader
        title={t("Return to {shop}", { shop })}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Link
              href={`/orders/${order.id}`}
              className="underline decoration-line underline-offset-4 hover:decoration-current"
            >
              {order.title}
            </Link>
            {record.order.isSample && <SampleTag />}
          </span>
        }
        menu={<ReturnMenu id={record.id} />}
      />
      <section aria-label={t("What can I do now?")} className="mb-10">
        <AnswerHeading
          situation={situation}
          className="max-w-3xl text-2xl font-semibold tracking-[-0.022em] text-balance lg:text-answer"
        >
          {answer.title}
        </AnswerHeading>
        <p className="mt-2 mb-5 max-w-prose text-muted">{answer.reason}</p>
        {situation === "declare" && (
          <p className="mb-5 max-w-prose text-sm text-muted">
            {t(
              'If the shop has a function called "withdraw from contract here", use that. You get a confirmation. Otherwise send our message.',
            )}
          </p>
        )}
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
        {next && next.step !== "late" && next.by && (
          <div className="mt-4">
            <ReminderNote
              account={account}
              by={next.by}
              days={5}
              calendar={`/api/calendar?return=${record.id}`}
              sample={record.order.isSample}
            />
          </div>
        )}
      </section>
      <div className="mb-10 sm:mb-12">
        <Lifeline
          label={t("Timeline of this purchase")}
          stages={buildLifeline(
            { ...order, returns: order.returns.filter((r) => r.id === record.id), openPieces: 0 },
            account,
          )}
        />
      </div>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-16">
        <div className="grid min-w-0 content-start gap-10">
          <Section title={t("How far it is")}>
            <Steps label={t("How far it is")} steps={steps} />
          </Section>
          <ReturnNotes key={record.id} id={record.id} notes={record.notes ?? ""} />
        </div>
        <aside aria-label={t("Details")} className="grid min-w-0 content-start gap-10 md:grid-cols-2 lg:grid-cols-1">
          <section>
            <h2 className="mb-3 flex min-h-9 items-center text-lg">{t("Details")}</h2>
            <Facts
              items={[
                [
                  t("Going back"),
                  record.items.map((i) => (i.quantity > 1 ? `${i.quantity} x ${i.name}` : i.name)).join(", "),
                ],
                [t("Expected||amount"), money(refund.expectedMinor)],
                ...(openAmount(refund) > 0 && refund.receivedMinor > 0
                  ? [[t("Still missing"), money(openAmount(refund))] as [string, string]]
                  : []),
                ...(record.reason ? [[t("Reason"), t.known(record.reason)] as [string, string]] : []),
                ...(record.askedOn ? [[t("Asked the shop"), day(record.askedOn)] as [string, string]] : []),
                ...(record.trackingNumber
                  ? [
                      [
                        t("Parcel"),
                        [record.carrier && t.known(record.carrier), record.trackingNumber].filter(Boolean).join(" "),
                      ] as [string, string],
                    ]
                  : []),
              ]}
            />
          </section>
          <section>
            <h2 className="mb-3 flex min-h-9 items-center text-lg">{t("History")}</h2>
            <ol className="grid gap-2 text-sm">
              {record.events.map((e) => (
                <li key={e.id} className="flex justify-between gap-4">
                  <span>{e.to === "initiated" ? t("Return started") : t(RETURN_LABELS[e.to])}</span>
                  <span className="shrink-0 text-muted">
                    {e.on ? day(e.on) : formatDateTime(e.at, account.timezone, locale)}
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-2 text-xs text-muted">{t("Shows the day you entered, or when you recorded the step.")}</p>
          </section>
        </aside>
      </div>
    </>
  );
}
