import { getT, titled } from "@/i18n/server";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { AddCredit, MarkDelivered } from "@/features/orders/components/order-actions";
import { LegalRights } from "@/features/orders/components/rights";
import { getOrder } from "@/features/orders/queries";
import { Letter } from "@/features/returns/components/letter";
import { suggestedReplyBy, type LetterFacts } from "@/features/returns/letters";
import { canStillGoBack } from "@/features/returns/pieces";
import { openAmount } from "@/features/returns/refund";
import { repairExtends } from "@/features/returns/rights";
import { carrierName } from "@/features/tracking/carriers";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { uuid } from "@/lib/validation";

export const generateMetadata = titled("Something is wrong");

const TOPICS = ["broken", "missing", "money"] as const;
type Topic = (typeof TOPICS)[number];
const GERMAN_SPEAKING = ["DE", "AT", "CH"];

/** Four things go wrong with a purchase. Each leads to what the person can do, never to a dead end. */
export default async function HelpPage({ params, searchParams }: PageProps<"/orders/[id]/help">) {
  const t = await getT();
  const { id } = await params;
  const { about } = await searchParams;
  if (!uuid.safeParse(id).success) notFound();
  const account = await getAccount();
  const order = await getOrder(account, id);
  if (!order || order.status === "cancelled") notFound();

  const topic = TOPICS.find((x): x is Topic => x === about);
  const here = `/orders/${order.id}/help`;
  const day = (d: string) => formatDate(d, account.locale);
  const money = (minor: number) => formatMoney(minor, order.currency, account.locale);
  const shop = order.retailer.name;
  const delivered = order.status === "delivered";
  const language = GERMAN_SPEAKING.includes(account.country) ? "de" : "en";
  const facts: LetterFacts = {
    products: order.items.map((i) => ({ name: i.name, quantity: i.quantity })),
    currency: order.currency,
    orderNumber: order.orderNumber,
    orderedOn: order.orderedOnKnown ? order.orderedOn : null,
    deliveredOn: order.deliveredOn,
    replyBy: suggestedReplyBy(account.today, account.country),
    name: account.name,
  };
  const back = (
    <Link
      href={`/orders/${order.id}`}
      className="underline decoration-line underline-offset-4 hover:decoration-current"
    >
      {order.title}
    </Link>
  );
  const paid = Math.max(0, order.totalMinor - order.refunds.reduce((sum, r) => sum + r.receivedMinor, 0));
  const credit = (
    <AddCredit
      orderId={order.id}
      today={account.today}
      currency={order.currency}
      locale={account.locale}
      paidMinor={paid}
    />
  );

  if (!topic) {
    const goesBack = canStillGoBack(order);
    const rows: { href: string; title: string; text: string }[] = [
      ...(delivered && order.openPieces > 0
        ? [
            {
              href: `/orders/${order.id}/return`,
              title: t("I want to send it back"),
              text:
                goesBack && order.returnWindow.deadline
                  ? t("Possible until {date}.", {
                      date: `${day(order.returnWindow.deadline)}${order.returnWindow.estimated ? ` ${t("(estimated)")}` : ""}`,
                    })
                  : t("The return window is over or not known. The shop may still accept it."),
            },
          ]
        : []),
      ...(delivered
        ? [
            {
              href: `${here}?about=broken`,
              title: t("It is broken or faulty"),
              text: t("Also possible long after the return window."),
            },
          ]
        : []),
      {
        href: `${here}?about=missing`,
        title: t("It never arrived"),
        text: t("With a message to the shop that you can send."),
      },
      {
        href: `${here}?about=money`,
        title: t("The wrong amount came back"),
        text: t("Ask for the rest, correct an amount or add money without a return."),
      },
    ];
    return (
      <div className="max-w-2xl">
        <PageHeader title={t("Something is wrong")} description={back} />
        <ul className="divide-y border-y">
          {rows.map((r) => (
            <li key={r.href}>
              <Link
                href={r.href}
                className="flex min-h-16 items-center justify-between gap-4 py-3.5 hover:bg-sunken/60 focus-visible:-outline-offset-2 sm:px-2"
              >
                <span>
                  <span className="block font-medium">{r.title}</span>
                  <span className="block text-sm text-muted">{r.text}</span>
                </span>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const page = (title: string, children: ReactNode) => (
    <div className="max-w-2xl">
      <PageHeader title={title} description={back} />
      <div className="grid gap-8">{children}</div>
    </div>
  );

  if (topic === "broken") {
    if (!delivered)
      return page(
        t("It is broken or faulty"),
        <NotDelivered text={t("This order is not marked as delivered yet. Your rights count from the delivery.")}>
          <MarkDelivered
            id={order.id}
            orderedOn={order.orderedOn}
            today={account.today}
            parcels={order.shipments.length}
          />
        </NotDelivered>,
      );
    const isPrivate = order.returnWindow.askSeller || order.boughtFromBusiness === false;
    return page(
      t("It is broken or faulty"),
      <>
        <LegalRights order={order} account={account} heading="h2" />
        <div className="grid max-w-prose gap-2 text-sm">
          {isPrivate ? (
            <p>
              {t(
                "Private sellers often exclude these rights. Check the listing and what {shop} offers to protect buyers.",
                {
                  shop,
                },
              )}
            </p>
          ) : (
            <p>
              {t(
                "If new goods are defective, you usually have rights against the seller for at least 2 years from delivery, first to repair or replacement.",
              )}
            </p>
          )}
          {repairExtends(account.country, order.orderedOn) && !isPrivate && (
            <p>{t("After a repair, your period is extended once by 12 months.")}</p>
          )}
          <p>{t("A guarantee is voluntary and comes on top of your legal rights.")}</p>
        </div>
        <section className="grid gap-4">
          <h2 className="text-lg">{t("Write to {shop}", { shop })}</h2>
          <Letter kind="defect" facts={facts} language={language} today={account.today} />
        </section>
        {order.openPieces > 0 && (
          <section className="grid justify-items-start gap-3 border-t pt-6">
            <p className="max-w-prose text-sm text-muted">
              {t("Does it go back to the shop? Then start a return, so parcel and money are tracked.")}
            </p>
            <Button asChild variant="secondary">
              <Link href={`/orders/${order.id}/return?reason=broken`}>{t("Start return")}</Link>
            </Button>
          </section>
        )}
        <Advice t={t} />
      </>,
    );
  }

  if (topic === "missing") {
    if (delivered)
      return page(
        t("It never arrived"),
        <NotDelivered
          text={
            order.deliveredOn
              ? t("This order is marked as delivered on {date}. If that is wrong, change its status first.", {
                  date: day(order.deliveredOn),
                })
              : t("This order is marked as delivered. If that is wrong, change its status first.")
          }
        >
          <Button asChild>
            <Link href={`/orders/${order.id}/edit`}>{t("Edit order")}</Link>
          </Button>
        </NotDelivered>,
      );
    const parcel = order.shipments.find((s) => s.status !== "delivered") ?? order.shipments[0];
    const reported = parcel?.events.find((e) => e.source === "carrier" && e.description);
    return page(
      t("It never arrived"),
      <>
        <div className="grid max-w-prose gap-2 text-sm">
          <p>{t("Unless another date was agreed, shops usually have to deliver within 30 days.")}</p>
          <p>{t("If a parcel is lost on its way, that is usually the shop's problem, not yours.")}</p>
        </div>
        <section className="grid gap-4">
          <h2 className="text-lg">{t("Write to {shop}", { shop })}</h2>
          <Letter
            kind="missing"
            language={language}
            today={account.today}
            facts={{
              ...facts,
              expectedOn: parcel?.estimatedOn,
              parcel: parcel?.trackingNumber
                ? [parcel.carrier === "other" ? "" : carrierName(parcel.carrier), parcel.trackingNumber]
                    .filter(Boolean)
                    .join(" ")
                : null,
              lastStatus: reported?.description,
            }}
          />
        </section>
        <Advice t={t} />
      </>,
    );
  }

  const withMoney = order.returns.flatMap((r) => {
    const refund = order.refunds.find((x) => x.returnId === r.id);
    return refund && r.status !== "initiated" && r.status !== "closed" ? [{ id: r.id, refund }] : [];
  });
  return page(
    t("The wrong amount came back"),
    <>
      {withMoney.length > 0 ? (
        <ul className="divide-y border-y">
          {withMoney.map(({ id: returnId, refund }) => (
            <li key={returnId}>
              <Link
                href={`/returns/${returnId}?write=1`}
                className="flex min-h-16 items-center justify-between gap-4 py-3.5 hover:bg-sunken/60 focus-visible:-outline-offset-2 sm:px-2"
              >
                <span>
                  <span className="block font-medium">{t("Return to {shop}", { shop })}</span>
                  <span className="block text-sm text-muted">
                    {t("Expected {expected}, received {received}", {
                      expected: money(refund.expectedMinor),
                      received: money(refund.receivedMinor),
                    })}
                    {openAmount(refund) > 0 &&
                      refund.receivedMinor > 0 &&
                      `. ${t("{amount} still missing", { amount: money(openAmount(refund)) })}`}
                  </span>
                </span>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">{t("No return of this order is waiting for money.")}</p>
      )}
      <section className="grid justify-items-start gap-3">
        <h2 className="text-lg">{t("Money back without a return")}</h2>
        <p className="max-w-prose text-sm text-muted">
          {t("A credit or a price reduction. It is taken off your spending for this order.")}
        </p>
        {credit}
      </section>
    </>,
  );
}

const NotDelivered = ({ text, children }: { text: string; children: ReactNode }) => (
  <div className="grid justify-items-start gap-4">
    <Notice>{text}</Notice>
    {children}
  </div>
);

const Advice = ({ t }: { t: Awaited<ReturnType<typeof getT>> }) => (
  <p className="max-w-prose border-t pt-6 text-sm text-muted">
    {t(
      "If you are stuck, a consumer advice centre can help, or the European Consumer Centre for shops in other EU countries. This is general information, not legal advice.",
    )}
  </p>
);
