import type { Metadata } from "next";
import Link from "next/link";
import { DeadlineForm } from "@/features/marketing/components/deadline-form";
import { h2, LawNotes, NextStep, pageTitle, shareImage, wrap } from "@/features/marketing/components/parts";
import { getShopsOrNone } from "@/features/marketing/shop-queries";
import { isChecked } from "@/features/marketing/shops";
import { readStart } from "@/features/marketing/start";
import { languageAlternates, localPath } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { todayIn } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { COUNTED_FROM } from "@/features/marketing/content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  const title = t("Work out your return deadline: how long can you send it back?");
  const description = t(
    "Choose the shop and the day of delivery. You see the last day to send it back, the source, and your 14 days by law. Without an account.",
  );
  return {
    title,
    description,
    alternates: languageAlternates("/rueckgabefrist", t.language),
    openGraph: { title, description, url: localPath("/rueckgabefrist", t.language), images: shareImage(t.language) },
  };
}

export default async function DeadlinePage({ searchParams }: PageProps<"/rueckgabefrist">) {
  const [t, shops, query] = await Promise.all([getT(), getShopsOrNone(), searchParams]);
  const today = todayIn("Europe/Berlin");
  const checked = shops.filter(isChecked);
  return (
    <div className={`${wrap} pt-8 sm:pt-14`}>
      <h1 className={pageTitle}>{t("How long can you still return this?")}</h1>
      <p className="mt-5 max-w-[38rem] text-lg text-muted">
        {t(
          "Choose the shop and the day the parcel arrived. You get the last day to send it back, and where it comes from.",
        )}
      </p>
      <div className="mt-10 pb-12 sm:pb-16">
        <DeadlineForm shops={shops} start={readStart(query, today)} today={today} />
      </div>
      <NextStep t={t} />
      <LawNotes t={t} />
      {checked.length > 0 && (
        <section className="border-t py-10 sm:py-14">
          <h2 className={h2}>{t("Return periods we checked")}</h2>
          <p className="mt-3 max-w-prose text-muted">
            {t(
              "Read on the shops' own pages, for online orders in Germany. Shops change their terms, so each entry shows when we last looked.",
            )}
          </p>
          <ul className="mt-6 grid gap-x-16 sm:grid-cols-2">
            {checked.map((shop) => (
              <li key={shop.slug} className="border-b">
                <Link
                  href={localPath(`/rueckgabefrist/${shop.slug}`, t.language)}
                  className="group flex items-baseline justify-between gap-4 rounded-sm py-3"
                >
                  <span className="min-w-0">
                    <span className="block font-medium underline-offset-4 group-hover:underline">{shop.name}</span>
                    <span className="block text-xs text-muted">
                      {t("checked on {date}", { date: formatDate(shop.checkedOn, t.language) })}
                    </span>
                  </span>
                  <span className="text-right text-sm">
                    {t(COUNTED_FROM[shop.basis] ?? COUNTED_FROM.delivery!, { n: shop.windowDays })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-sm text-muted">
            {t("OWNLY AI is independent and has no connection to these shops.")}
          </p>
        </section>
      )}
    </div>
  );
}
