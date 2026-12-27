import { getT, titled } from "@/i18n/server";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { OrderForm } from "@/features/orders/components/order-form";
import { getOrderForm, listShops } from "@/features/orders/form-queries";
import { listCategories } from "@/features/orders/queries";
import { uuid } from "@/lib/validation";

export const generateMetadata = titled("Edit order");

export default async function EditOrderPage({ params }: PageProps<"/orders/[id]/edit">) {
  const t = await getT();
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const account = await getAccount();
  const [order, shops, categories] = await Promise.all([
    getOrderForm(account, id),
    listShops(account),
    listCategories(account),
  ]);
  if (!order) notFound();
  return (
    <>
      <PageHeader
        title={t("Edit order")}
        description={[order.form.retailerName, order.form.items[0]?.name].filter(Boolean).join(", ")}
      />
      <OrderForm
        start={order.form}
        order={{ id, updatedAt: order.updatedAt }}
        shops={shops}
        categories={categories}
        account={{
          id: account.userId,
          locale: account.locale,
          today: account.today,
          country: account.country,
          reminderDays: account.reminderDays,
        }}
      />
    </>
  );
}
