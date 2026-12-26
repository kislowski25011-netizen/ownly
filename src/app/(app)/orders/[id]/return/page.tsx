import { getT, titled } from "@/i18n/server";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { getOrder } from "@/features/orders/queries";
import { CreateReturn } from "@/features/returns/components/create-return";
import { formatDate } from "@/lib/format";
import { uuid } from "@/lib/validation";

export const generateMetadata = titled("Start a return");

export default async function StartReturnPage({ params }: PageProps<"/orders/[id]/return">) {
  const t = await getT();
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const account = await getAccount();
  const order = await getOrder(account, id);
  if (!order || order.status === "cancelled") notFound();
  const w = order.returnWindow;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={t("Return to {shop}", { shop: order.retailer.name })}
        description={
          w.deadline
            ? t(w.state === "passed" ? "The return window ended on {date}." : "Send it back by {date}.", {
                date: `${formatDate(w.deadline, account.locale)}${w.estimated ? ` ${t("(estimated)")}` : ""}`,
              })
            : w.explanation
        }
      />
      <CreateReturn orderId={order.id} items={order.items} currency={order.currency} locale={account.locale} />
    </div>
  );
}
