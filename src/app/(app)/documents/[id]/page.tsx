import { getT, titled } from "@/i18n/server";
import { Download } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SampleTag } from "@/components/ui/feedback";
import { Facts, PageHeader } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { DeleteDocument, DocumentDetails, ReadDocument } from "@/features/documents/components/document-actions";
import type { Extracted } from "@/features/documents/extraction";
import { getDocument, signedUrl } from "@/features/documents/queries";
import { currentOrders } from "@/features/orders/queries";
import { getAiProvider } from "@/lib/ai";
import { todayIn } from "@/lib/dates";
import { formatBytes, formatDate, formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { uuid } from "@/lib/validation";

export const generateMetadata = titled("Document");

export default async function DocumentPage({ params }: PageProps<"/documents/[id]">) {
  const t = await getT();
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const account = await getAccount();
  const document = await getDocument(account, id);
  if (!document) notFound();
  const [view, download, orders] = await Promise.all([
    signedUrl(account, document.storagePath),
    signedUrl(account, document.storagePath, document.title),
    currentOrders(account),
  ]);
  const read = document.extractionStatus === "extracted" ? (document.extracted as Extracted) : null;
  const options = orders.map((o) => ({
    id: o.id,
    label: `${o.retailer.name}: ${o.title} (${formatDay(o.orderedOn, account.locale, account.today)})`,
    items: o.items.map((i) => ({ id: i.id, name: i.name })),
  }));
  if (document.order && !options.some((o) => o.id === document.order!.id))
    options.unshift({
      id: document.order.id,
      label: `${document.order.retailer} ${document.order.number ?? ""}`,
      items: [],
    });
  const money = (v: number | null) => (v === null ? t("Not found") : formatMoney(v, read!.currency, account.locale));

  return (
    <>
      <PageHeader
        above={
          document.isSample && (
            <div className="mb-1">
              <SampleTag />
            </div>
          )
        }
        title={document.title}
        description={t("{size}, added {date}", {
          size: formatBytes(document.sizeBytes, account.locale),
          date: formatDate(todayIn(account.timezone, new Date(document.createdAt)), account.locale),
        })}
        actions={
          <>
            {download && (
              <Button asChild variant="secondary">
                <a href={download}>
                  <Download aria-hidden />
                  {t("Download")}
                </a>
              </Button>
            )}
            <DeleteDocument id={document.id} title={document.title} />
          </>
        }
      />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12">
        <div className="min-w-0">
          {!view ? (
            <p role="alert" className="rounded-lg bg-danger-soft p-5 text-danger">
              {t("The file could not be opened. Reload the page to try again.")}
            </p>
          ) : document.mimeType === "application/pdf" ? (
            <iframe
              src={`${view}#navpanes=0&view=FitH`}
              title={document.title}
              className="h-[70dvh] w-full rounded-lg border bg-surface"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- private, short-lived link that must not pass through the image cache
            <img src={view} alt={document.title} className="max-h-[80dvh] rounded-lg border bg-surface" />
          )}
          {document.mimeType === "application/pdf" && view && (
            <p className="mt-2 text-sm text-muted">
              {t.rich("No preview? {link}.", {
                link: (
                  <a href={view} target="_blank" rel="noreferrer noopener" className="underline underline-offset-4">
                    {t("Open the PDF in a new tab")}
                  </a>
                ),
              })}
            </p>
          )}
        </div>
        <aside aria-label={t("Details")} className="grid min-w-0 content-start gap-10">
          {read ? (
            <section>
              <h2 className="mb-1 text-lg">{t("Check these details")}</h2>
              <p className="mb-4 text-sm text-muted">
                {t("Read by AI. It can be wrong, so compare it with the document.")}
              </p>
              <Facts
                items={[
                  [t("Shop"), read.retailer ?? t("Not found")],
                  [t("Order no."), read.orderNumber ?? t("Not found")],
                  [
                    t("Date"),
                    (read.orderDate ?? read.invoiceDate)
                      ? formatDate((read.orderDate ?? read.invoiceDate)!, account.locale)
                      : t("Not found"),
                  ],
                  [t("Total"), money(read.totalMinor)],
                  [t("VAT"), money(read.vatMinor)],
                  [
                    t("Products"),
                    read.items.length ? read.items.map((i) => `${i.quantity} x ${i.name}`).join(", ") : t("Not found"),
                  ],
                ]}
              />
              {read.checks.length > 0 && (
                <ul className="mt-4 grid gap-1 rounded-md bg-warning-soft px-3.5 py-2.5 text-sm">
                  {read.checks.map((c) => (
                    <li key={c}>{t.known(c)}</li>
                  ))}
                </ul>
              )}
              <Button asChild className="mt-4">
                <Link href={`/orders/new?document=${document.id}`}>{t("Review and add order")}</Link>
              </Button>
            </section>
          ) : (
            !document.order &&
            !document.isSample && (
              <section>
                <h2 className="mb-3 flex min-h-9 items-center text-lg">{t("Turn it into an order")}</h2>
                {document.extractionStatus === "failed" && (
                  <p className="mb-3 text-sm text-danger">{t("The last attempt could not read this file.")}</p>
                )}
                <ReadDocument
                  id={document.id}
                  state={!getAiProvider() ? "not-configured" : account.aiConsent ? "ready" : "no-consent"}
                />
              </section>
            )
          )}
          <section>
            <h2 className="mb-3 flex min-h-9 items-center text-lg">{t("Details")}</h2>
            <DocumentDetails
              key={`${document.title}${document.kind}${document.order?.id}${document.item?.id}`}
              id={document.id}
              title={document.title}
              kind={document.kind}
              orderId={document.order?.id ?? ""}
              itemId={document.item?.id ?? ""}
              orders={options}
            />
            {document.order && (
              <p className="mt-4 text-sm">
                <Link
                  href={`/orders/${document.order.id}`}
                  className="underline decoration-line underline-offset-4 hover:decoration-current"
                >
                  {t("Open the order from {shop}", { shop: document.order.retailer })}
                </Link>
              </p>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
