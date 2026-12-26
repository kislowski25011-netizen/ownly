import { getT, titled } from "@/i18n/server";
import { PageHeader } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import type { Extracted } from "@/features/documents/extraction";
import { getDocument } from "@/features/documents/queries";
import { OrderForm, type OrderDraft } from "@/features/orders/components/order-form";
import { listCategories, listRetailers } from "@/features/orders/queries";
import { uuid } from "@/lib/validation";

export const generateMetadata = titled("Add order");

export default async function NewOrderPage({ searchParams }: PageProps<"/orders/new">) {
  const t = await getT();
  const { document: documentId } = await searchParams;
  const account = await getAccount();
  const [retailers, categories, document] = await Promise.all([
    listRetailers(account),
    listCategories(account),
    uuid.safeParse(documentId).success ? getDocument(account, documentId as string) : null,
  ]);
  const read = document?.extractionStatus === "extracted" ? (document.extracted as Extracted | null) : null;
  const categoryId = (slug?: string | null) => categories.find((c) => c.slug === slug)?.id ?? "";
  const draft: OrderDraft = {
    documentId: document && !document.order ? document.id : undefined,
    retailerName: read?.retailer ?? "",
    orderNumber: read?.orderNumber ?? "",
    status: "ordered",
    orderedOn: read?.orderDate ?? read?.invoiceDate ?? account.today,
    deliveredOn: "",
    currency: read?.currency ?? account.currency,
    shipping: read?.shippingMinor ?? null,
    discount: read?.discountMinor ?? null,
    total: read?.totalMinor ?? null,
    returnDeadline: "",
    notes: "",
    items: read?.items.length
      ? read.items.map((i) => ({
          name: i.name,
          quantity: i.quantity,
          price: i.unitPriceMinor,
          categoryId: categoryId(i.category),
        }))
      : [{ name: "", quantity: 1, price: null, categoryId: "" }],
  };
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={t("Add order")} />
      <OrderForm
        draft={draft}
        retailers={retailers.map((r) => r.name)}
        categories={categories}
        locale={account.locale}
        today={account.today}
        documentTitle={read ? document?.title : undefined}
      />
    </div>
  );
}
