import { getT, titled } from "@/i18n/server";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { getOrder } from "@/features/orders/queries";
import { CreateReturn } from "@/features/returns/components/create-return";
import { nextReturnStep } from "@/features/returns/lifecycle";
import { usedAmount } from "@/features/returns/refund";
import { formatDate } from "@/lib/format";
import { uuid } from "@/lib/validation";

export const generateMetadata = titled("Start return");

export default async function StartReturnPage({ params, searchParams }: PageProps<"/orders/[id]/return">) {
  const t = await getT();
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const account = await getAccount();
  const order = await getOrder(account, id);
  if (!order || order.status === "cancelled") notFound();
  const items = order.items.filter((i) => i.openQuantity > 0);
  if (items.length === 0) redirect(`/orders/${order.id}`);

  const next = nextReturnStep({ declaredOn: null }, order.returnWindow, order.withdrawalUntil, account.today);
  const day = (d: string) => `${formatDate(d, account.locale)}${next.estimated ? ` ${t("(estimated)")}` : ""}`;
  const description =
    next.step === "declare"
      ? t("Tell the shop by {date} that you are withdrawing. Just sending it back is not enough.", {
          date: day(next.by),
        })
      : next.step === "late"
        ? t("The return window ended on {date}. Ask the shop whether it still accepts the return.", {
            date: day(next.ended),
          })
        : next.by
          ? t("Send it back by {date}.", { date: day(next.by) })
          : order.returnWindow.explanation;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("Return to {shop}", { shop: order.retailer.name })} description={description} />
      <CreateReturn
        orderId={order.id}
        items={items.map((i) => ({
          id: i.id,
          name: i.name,
          quantity: i.openQuantity,
          unitPriceMinor: i.unitPriceMinor,
        }))}
        paid={{
          totalMinor: order.totalMinor,
          shippingMinor: order.shippingMinor,
          discountMinor: order.discountMinor,
          lines: order.items.map((i) => ({ id: i.id, quantity: i.quantity, unitPriceMinor: i.unitPriceMinor })),
        }}
        earlier={{
          refundsMinor: order.refunds.reduce((sum, r) => sum + usedAmount(r), 0),
          pieces: Object.fromEntries(order.items.map((i) => [i.id, i.quantity - i.openQuantity])),
        }}
        broken={(await searchParams).reason === "broken"}
        currency={order.currency}
        locale={account.locale}
      />
    </div>
  );
}
