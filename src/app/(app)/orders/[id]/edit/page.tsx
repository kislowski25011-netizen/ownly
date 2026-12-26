import { getT, titled } from "@/i18n/server";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { OrderForm } from "@/features/orders/components/order-form";
import { getOrder, listCategories, listRetailers } from "@/features/orders/queries";
import { uuid } from "@/lib/validation";

export const generateMetadata = titled("Edit order");

export default async function EditOrderPage({ params }: PageProps<"/orders/[id]/edit">) {
  const t = await getT();
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const account = await getAccount();
  const [order, retailers, categories] = await Promise.all([
    getOrder(account, id),
    listRetailers(account),
    listCategories(account),
  ]);
  if (!order) notFound();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={t("Edit order")} description={`${order.retailer.name}, ${order.title}`} />
      <OrderForm
        retailers={retailers.map((r) => r.name)}
        categories={categories}
        locale={account.locale}
        today={account.today}
        draft={{
          id: order.id,
          retailerName: order.retailer.name,
          orderNumber: order.orderNumber ?? "",
          status: order.status,
          orderedOn: order.orderedOn,
          deliveredOn: order.deliveredOn ?? "",
          currency: order.currency,
          shipping: order.shippingMinor || null,
          discount: order.discountMinor || null,
          total: order.totalMinor,
          returnDeadline: order.returnDeadline ?? "",
          notes: order.notes ?? "",
          items: order.items.map((i) => ({
            id: i.id,
            name: i.name,
            quantity: i.quantity,
            price: i.unitPriceMinor,
            categoryId: i.categoryId ?? "",
          })),
        }}
      />
    </div>
  );
}
