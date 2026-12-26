import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SampleTag, Status } from "@/components/ui/feedback";
import { Lifeline } from "@/components/ui/lifeline";
import { Facts, PageHeader, Panel, Section } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { REFUND_CHECK_DAYS } from "@/features/insights/insights";
import { buildLifeline } from "@/features/orders/lifeline";
import { getOrder } from "@/features/orders/queries";
import { DeleteReturn, RefundReminder, ReturnActions, ReturnNotes } from "@/features/returns/components/return-actions";
import { OPEN_RETURN_STATUSES, RETURN_LABELS } from "@/features/returns/lifecycle";
import { getReturn } from "@/features/returns/queries";
import { returnTone } from "@/features/returns/tone";
import { addDays, daysBetween } from "@/lib/dates";
import { formatDate, formatDateTime } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { uuid } from "@/lib/validation";

export const metadata: Metadata = { title: "Return" };

export default async function ReturnPage({ params }: PageProps<"/returns/[id]">) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const account = await getAccount();
  const record = await getReturn(account, id);
  if (!record) notFound();
  const order = await getOrder(account, record.order.id);
  if (!order) notFound();

  const money = (minor: number) => formatMoney(minor, record.order.currency, account.locale);
  const day = (d: string) => formatDate(d, account.locale);
  const isOpen = OPEN_RETURN_STATUSES.includes(record.status);
  const waited = record.shippedOn ? daysBetween(record.shippedOn, account.today) : null;
  const late = isOpen && waited !== null && waited > REFUND_CHECK_DAYS;

  return (
    <>
      <PageHeader
        above={
          <div className="mb-1 flex items-center gap-2">
            <Status tone={returnTone(record.status)}>{RETURN_LABELS[record.status]}</Status>
            {record.order.isSample && <SampleTag />}
          </div>
        }
        title={`Return to ${record.order.retailer}`}
        description={
          <>
            From{" "}
            <Link
              href={`/orders/${order.id}`}
              className="underline decoration-line underline-offset-4 hover:decoration-current"
            >
              {order.title}
            </Link>
          </>
        }
        actions={<DeleteReturn id={record.id} />}
      />
      <Panel className="mb-10 p-5 sm:p-7">
        <Lifeline
          stages={buildLifeline({ ...order, returns: order.returns.filter((r) => r.id === record.id) }, account)}
        />
      </Panel>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-12">
        <div className="grid min-w-0 content-start gap-10">
          <Section title={isOpen ? "What happens next" : "Result"}>
            <div className="grid gap-4">
              <p className="max-w-prose">
                {record.status === "initiated" &&
                  (order.returnWindow.deadline
                    ? `Pack it and send it by ${day(order.returnWindow.deadline)}${order.returnWindow.estimated ? " (estimated)" : ""}. Register the return with the shop first.`
                    : "Register the return with the shop, then send it back.")}
                {["shipped", "received", "refund_pending"].includes(record.status) &&
                  record.shippedOn &&
                  (late
                    ? `You sent this ${waited} days ago and no refund is recorded. In the EU, shops generally have to refund within 14 days of your withdrawal, but may wait until the goods or proof of shipping arrive. It is reasonable to ask now.`
                    : `The refund usually follows once the shop has checked the parcel. We remind you if nothing is recorded by ${day(addDays(record.shippedOn, REFUND_CHECK_DAYS + 1))}.`)}
                {record.status === "refunded" &&
                  `${record.refund ? money(record.refund.receivedMinor) : "The refund"} arrived${record.refund?.receivedOn ? ` on ${day(record.refund.receivedOn)}` : ""}.${record.refund && record.refund.receivedMinor < record.refund.expectedMinor ? ` That is ${money(record.refund.expectedMinor - record.refund.receivedMinor)} less than expected.` : ""}`}
                {record.status === "rejected" &&
                  "The shop did not accept this return. A consumer advice centre (Verbraucherzentrale in Germany) can tell you whether that is justified."}
                {record.status === "closed" && "Closed without a recorded refund."}
              </p>
              <div className="flex flex-wrap gap-2">
                <ReturnActions
                  id={record.id}
                  status={record.status}
                  today={account.today}
                  expected={record.refund?.expectedMinor ?? 0}
                  currency={record.order.currency}
                  locale={account.locale}
                />
                {record.shippedOn && isOpen && (
                  <RefundReminder
                    german={["DE", "AT", "CH"].includes(account.country)}
                    facts={{
                      shop: record.order.retailer,
                      orderNumber: record.order.number,
                      products: record.items.map((i) => (i.quantity > 1 ? `${i.quantity} x ${i.name}` : i.name)),
                      sentOn: day(record.shippedOn),
                      amount: money(record.refund?.expectedMinor ?? 0),
                      carrier: record.carrier,
                      trackingNumber: record.trackingNumber,
                      name: account.name,
                    }}
                  />
                )}
              </div>
            </div>
          </Section>
          <ReturnNotes key={record.notes ?? ""} id={record.id} notes={record.notes ?? ""} />
        </div>
        <aside aria-label="Details" className="grid min-w-0 content-start gap-10 md:grid-cols-2 lg:grid-cols-1">
          <section>
            <h2 className="mb-3 flex min-h-9 items-center text-lg">Details</h2>
            <Facts
              items={[
                [
                  "Going back",
                  record.items.map((i) => (i.quantity > 1 ? `${i.quantity} x ${i.name}` : i.name)).join(", "),
                ],
                ...(record.refund ? [["Expected", money(record.refund.expectedMinor)] as [string, string]] : []),
                ...(record.reason ? [["Reason", record.reason] as [string, string]] : []),
                ...(record.shippedOn ? [["Sent on", day(record.shippedOn)] as [string, string]] : []),
                ...(record.trackingNumber
                  ? [["Parcel", [record.carrier, record.trackingNumber].filter(Boolean).join(" ")] as [string, string]]
                  : []),
              ]}
            />
          </section>
          <section>
            <h2 className="mb-3 flex min-h-9 items-center text-lg">History</h2>
            <ol className="grid gap-2 text-sm">
              {record.events.map((e) => (
                <li key={e.id} className="flex justify-between gap-4">
                  <span>{e.to === "initiated" ? "Return started" : RETURN_LABELS[e.to]}</span>
                  <span className="shrink-0 text-muted">{formatDateTime(e.at, account.timezone, account.locale)}</span>
                </li>
              ))}
            </ol>
            <p className="mt-2 text-xs text-muted">Shows when you recorded each step.</p>
          </section>
        </aside>
      </div>
    </>
  );
}
