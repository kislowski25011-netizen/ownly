import { getT, titled } from "@/i18n/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/feedback";
import { PageHeader, Section } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { DocumentSearch } from "@/features/documents/components/search";
import { UploadButton } from "@/features/documents/components/upload";
import { DOCUMENT_KINDS, DOCUMENT_LABELS, WARRANTY_LABELS, type WarrantyKind } from "@/features/documents/kinds";
import { searchDocuments, warrantyList } from "@/features/documents/queries";
import { SampleNote } from "@/features/samples/note";
import { todayIn } from "@/lib/dates";
import { formatDate, formatDay } from "@/lib/format";

export const generateMetadata = titled("Documents");

const FEW = 50;
const ALL = 1000;
const row =
  "-mx-3 flex min-h-14 items-center gap-x-4 rounded-md px-3 py-2 hover:bg-sunken focus-visible:-outline-offset-2";

export default async function DocumentsPage({ searchParams }: PageProps<"/documents">) {
  const t = await getT();
  const { q, kind, upload, page: pageParam, warranties: shown } = await searchParams;
  const account = await getAccount();
  const query = typeof q === "string" ? q.slice(0, 100) : undefined;
  const wanted = DOCUMENT_KINDS.find((k) => k === kind);
  const asked = Number(pageParam);
  const ended = shown === "ended";
  const [{ documents, total, page, pageCount }, warranties] = await Promise.all([
    searchDocuments(account, { query, kind: wanted, page: Number.isInteger(asked) && asked > 0 ? asked : 1 }),
    warrantyList(account, ended ? "ended" : "running", shown === "all" ? ALL : FEW),
  ]);
  const filtered = Boolean(query || wanted);
  const address = (change: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const all = { q: query, kind: wanted, warranties: typeof shown === "string" ? shown : undefined, ...change };
    for (const [key, value] of Object.entries(all)) if (value) params.set(key, value);
    return `/documents${params.size ? `?${params}` : ""}`;
  };
  if (documents.length === 0 && page > 1) redirect(address({}));
  const day = (at: string) => formatDay(todayIn(account.timezone, new Date(at)), account.locale, account.today);

  return (
    <>
      <PageHeader
        title={t("Documents")}
        description={t("Invoices, warranties and manuals, kept with the purchase they belong to.")}
        actions={(total > 0 || filtered) && <UploadButton defaultOpen={upload === "1"} key={String(upload)} />}
      />
      {total === 0 && !filtered ? (
        <div className="grid max-w-xl gap-5">
          <p className="text-lg">{t("Upload an invoice. If something breaks in a year, you will find it here.")}</p>
          <div>
            <p className="mb-1 text-xs text-muted">{t("This is what it will look like")}</p>
            <div className="flex min-h-14 items-center justify-between gap-4 border-y py-2 text-muted">
              <span>
                <span className="block font-medium">{t("Headphones invoice")}</span>
                <span className="block text-sm">
                  {t(DOCUMENT_LABELS.invoice)}, {t("your shop")}
                </span>
              </span>
              <span className="text-sm">{formatDay(account.today, account.locale, account.today)}</span>
            </div>
          </div>
          <div>
            <UploadButton defaultOpen={upload === "1"} key={String(upload)} />
          </div>
        </div>
      ) : (
        <>
          <DocumentSearch />
          <p role="status" className="mb-2 text-sm text-muted">
            {t.count(total, "1 document", "{n} documents")}
          </p>
          {documents.length === 0 ? (
            <Empty title={t("No document matches")}>{t("Try a shorter word or another type.")}</Empty>
          ) : (
            <ul className="divide-y">
              {documents.map((d) => {
                const review = d.extractionStatus === "extracted" && !d.order;
                return (
                  <li key={d.id}>
                    <Link href={`/documents/${d.id}`} className={row}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{d.title}</span>
                        <span className="block truncate text-sm text-muted">
                          {[t(DOCUMENT_LABELS[d.kind]), d.order?.retailer].filter(Boolean).join(", ")}
                          <span className="sm:hidden">, {day(d.createdAt)}</span>
                        </span>
                      </span>
                      {review && <span className="shrink-0 text-sm text-warning">{t("To review")}</span>}
                      <span className="shrink-0 text-sm text-muted max-sm:hidden">{day(d.createdAt)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {pageCount > 1 && (
            <nav aria-label={t("Pages")} className="mt-4 flex items-center justify-between gap-3 text-sm">
              {page > 1 ? (
                <Button asChild variant="secondary" size="sm">
                  <Link href={address({ page: page > 2 ? String(page - 1) : undefined })}>{t("Previous")}</Link>
                </Button>
              ) : (
                <span />
              )}
              <span className="text-muted">{t("Page {page} of {count}", { page, count: pageCount })}</span>
              {page < pageCount ? (
                <Button asChild variant="secondary" size="sm">
                  <Link href={address({ page: String(page + 1) })}>{t("Next")}</Link>
                </Button>
              ) : (
                <span />
              )}
            </nav>
          )}
        </>
      )}
      <Section
        title={ended ? t("Ended warranties") : t("Warranties")}
        className="mt-10"
        action={
          <Link
            href={address({ warranties: ended ? undefined : "ended" })}
            scroll={false}
            className="text-sm text-muted underline underline-offset-4 hover:text-ink"
          >
            {ended ? t("Show running ones") : t("Show ended ones")}
          </Link>
        }
      >
        {warranties.warranties.length ? (
          <ul className="divide-y">
            {warranties.warranties.map((w) => (
              <li key={w.id}>
                <Link href={`/orders/${w.orderId}`} className={row}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {w.item ?? t("Order from {shop}", { shop: w.retailer })}
                    </span>
                    <span className="block truncate text-sm text-muted">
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
        ) : (
          <p className="text-muted">
            {ended ? t("No warranty has ended.") : t("No running warranty saved. You can add one on any order.")}
          </p>
        )}
        {warranties.total > warranties.warranties.length && (
          <p className="mt-3 text-sm text-muted">
            {t("{shown} of {total} shown.", { shown: warranties.warranties.length, total: warranties.total })}{" "}
            {!ended && shown !== "all" && (
              <Link href={address({ warranties: "all" })} scroll={false} className="underline underline-offset-4">
                {t("Show all")}
              </Link>
            )}
          </p>
        )}
      </Section>
      {documents.some((d) => d.isSample) && <SampleNote t={t} />}
    </>
  );
}
