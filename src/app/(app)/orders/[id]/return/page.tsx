import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { getOrder } from "@/features/orders/queries";
import { CreateReturn } from "@/features/returns/components/create-return";
import { formatDate } from "@/lib/format";
import { uuid } from "@/lib/validation";

export const metadata: Metadata = { title: "Start a return" };

export default async function StartReturnPage({ params }: PageProps<"/orders/[id]/return">) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const account = await getAccount();
  const order = await getOrder(account, id);
  if (!order || order.status === "cancelled") notFound();
  const w = order.returnWindow;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={`Return to ${order.retailer.name}`}
        description={
          w.deadline
            ? `${w.state === "passed" ? "The return window ended on" : "Send it back by"} ${formatDate(w.deadline, account.locale)}${w.estimated ? " (estimated)" : ""}.`
            : w.explanation
        }
      />
      <CreateReturn orderId={order.id} items={order.items} currency={order.currency} locale={account.locale} />
    </div>
  );
}
