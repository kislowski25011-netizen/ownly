import { getT, titled } from "@/i18n/server";
import { FileText, Image as ImageIcon, SearchX } from "lucide-react";
import Link from "next/link";
import { Empty, SampleTag } from "@/components/ui/feedback";
import { PageHeader, Panel, Section } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { DocumentSearch } from "@/features/documents/components/search";
import { UploadButton } from "@/features/documents/components/upload";
import { DOCUMENT_KINDS, DOCUMENT_LABELS, WARRANTY_LABELS, type WarrantyKind } from "@/features/documents/kinds";
import { listDocuments, listWarranties } from "@/features/documents/queries";
import { todayIn } from "@/lib/dates";
import { formatDate } from "@/lib/format";

export const generateMetadata = titled("Documents");

export default async function DocumentsPage({ searchParams }: PageProps<"/documents">) {
  const t = await getT();
  const { q, kind, upload } = await searchParams;
  const account = await getAccount();
  const query = typeof q === "string" ? q.slice(0, 100) : undefined;
  const wanted = DOCUMENT_KINDS.find((k) => k === kind);
  const [documents, warranties] = await Promise.all([
    listDocuments(account, { query, kind: wanted }),
    listWarranties(account),
  ]);
  const running = warranties.filter((w) => w.endsOn >= account.today);
  const filtered = Boolean(query || wanted);

  return (
    <>
      <PageHeader
        title={t("Documents")}
        description={t("Invoices, warranties and manuals, kept with the purchase they belong to.")}
        actions={<UploadButton defaultOpen={upload === "1"} key={String(upload)} />}
      />
      {documents.length === 0 && !filtered ? (
        <Empty icon={FileText} title={t("No documents yet")}>
          {t("Upload an invoice as PDF or photo. If something breaks in a year, you will find it here.")}
        </Empty>
      ) : (
        <>
          <DocumentSearch />
          {documents.length === 0 ? (
            <Empty icon={SearchX} title={t("No document matches")}>
              {t("Try a shorter word or another type.")}
            </Empty>
          ) : (
            <Panel className="overflow-hidden">
              <ul className="divide-y">
                {documents.map((d) => {
                  const Icon = d.mimeType === "application/pdf" ? FileText : ImageIcon;
                  return (
                    <li key={d.id}>
                      <Link
                        href={`/documents/${d.id}`}
                        className="flex items-center gap-4 px-4 py-3.5 hover:bg-sunken/60 focus-visible:-outline-offset-2 sm:px-5"
                      >
                        <Icon aria-hidden className="size-5 shrink-0 text-muted" strokeWidth={1.7} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate font-medium">{d.title}</span>
                            {d.isSample && <SampleTag />}
                          </span>
                          <span className="block truncate text-sm text-muted">
                            {t(DOCUMENT_LABELS[d.kind])}
                            {d.order && `, ${d.order.retailer}`}
                          </span>
                        </span>
                        <span className="shrink-0 text-right text-sm text-muted">
                          {d.extractionStatus === "extracted" ? (
                            <span className="text-warning">{t("To review")}</span>
                          ) : (
                            formatDate(todayIn(account.timezone, new Date(d.createdAt)), account.locale)
                          )}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
        </>
      )}
      <Section title={t("Warranties")} className="mt-10">
        {running.length ? (
          <Panel className="overflow-hidden">
            <ul className="divide-y">
              {running.map((w) => (
                <li key={w.id}>
                  <Link
                    href={`/orders/${w.orderId}`}
                    className="flex items-baseline justify-between gap-4 px-4 py-3 hover:bg-sunken/60 focus-visible:-outline-offset-2 sm:px-5"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {w.item ?? t("Order from {shop}", { shop: w.retailer })}
                      </span>
                      <span className="block text-sm text-muted">
                        {t(WARRANTY_LABELS[w.kind as WarrantyKind].name)}, {w.retailer}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm">
                      {t("until {date}", { date: formatDate(w.endsOn, account.locale) })}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        ) : (
          <p className="text-muted">{t("No running warranty saved. You can add one on any order.")}</p>
        )}
      </Section>
    </>
  );
}
