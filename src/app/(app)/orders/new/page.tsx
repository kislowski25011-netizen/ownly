import { getT, titled } from "@/i18n/server";
import { PageHeader } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import type { Extracted } from "@/features/documents/extraction";
import { getDocument } from "@/features/documents/queries";
import { formFromMail } from "@/features/mail/form";
import { getWaitingMail } from "@/features/mail/queries";
import { OrderForm } from "@/features/orders/components/order-form";
import { listShops, recentShops } from "@/features/orders/form-queries";
import { emptyItem, type FormState } from "@/features/orders/form-state";
import { listCategories } from "@/features/orders/queries";
import { uuid } from "@/lib/validation";

export const generateMetadata = titled("Add order");

export default async function NewOrderPage({ searchParams }: PageProps<"/orders/new">) {
  const t = await getT();
  const { document: documentId, mail: mailId } = await searchParams;
  const account = await getAccount();
  const [shops, recent, categories, found, mail] = await Promise.all([
    listShops(account),
    recentShops(account),
    listCategories(account),
    uuid.safeParse(documentId).success ? getDocument(account, documentId as string) : null,
    getWaitingMail(account, mailId),
  ]);
  const document = found && !found.order ? found : null;
  const read = document?.extractionStatus === "extracted" ? (document.extracted as Extracted | null) : null;
  const empty: FormState = {
    retailerName: read?.retailer ?? "",
    arrival: null,
    status: "ordered",
    deliveredOn: "",
    // The date of an invoice is not the day someone ordered.
    orderedOn: read?.orderDate ?? "",
    fromBusiness: null,
    items: read?.items.length
      ? read.items.map((i, n) => ({
          key: `read-${n}`,
          name: i.name,
          quantity: String(i.quantity),
          price: i.unitPriceMinor,
          categoryId: categories.find((c) => c.slug === i.category)?.id ?? "",
        }))
      : [emptyItem("first")],
    total: read?.totalMinor ?? null,
    orderNumber: read?.orderNumber ?? "",
    currency: read?.currency ?? account.currency,
    shipping: read?.shippingMinor ?? null,
    discount: read?.discountMinor ?? null,
    returnDeadline: "",
    notes: "",
    tracking: { carrier: "", number: "" },
  };
  const start = mail ? formFromMail(mail, { categories, currency: account.currency, today: account.today }) : empty;
  return (
    <>
      <PageHeader title={t("What did you buy?")} />
      <OrderForm
        key={document?.id ?? mail?.id ?? "new"}
        start={start}
        shops={shops}
        recent={recent}
        categories={categories}
        document={
          document
            ? { id: document.id, title: document.title, readable: !read && document.mimeType === "application/pdf" }
            : undefined
        }
        mail={mail ? { id: mail.id, from: mail.sender } : undefined}
        filledFrom={read ? document?.title : undefined}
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
