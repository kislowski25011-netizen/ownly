import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { DeadlineForm } from "@/features/marketing/components/deadline-form";
import { h2, LawNotes, NextStep, Out, pageTitle, shareImage, wrap } from "@/features/marketing/components/parts";
import { COUNTED_FROM, SHOP_LEAD } from "@/features/marketing/content";
import { getPublicShops } from "@/features/marketing/shop-queries";
import { currentExtensions, isChecked, type CheckedShop } from "@/features/marketing/shops";
import { readStart } from "@/features/marketing/start";
import { languageAlternates, localPath } from "@/i18n/config";
import { getT } from "@/i18n/server";
import type { Translate } from "@/i18n/translate";
import { todayIn } from "@/lib/dates";
import { formatDate } from "@/lib/format";

/** Only shops whose own page was read. Everything else is a missing page, not an empty one. */
async function findShop(params: Promise<{ shop: string }>): Promise<CheckedShop> {
  const { shop: slug } = await params;
  const shop = (await getPublicShops()).find((s) => s.slug === slug);
  if (!shop || !isChecked(shop)) notFound();
  return shop;
}

export async function generateMetadata({ params }: PageProps<"/rueckgabefrist/[shop]">): Promise<Metadata> {
  const [t, shop] = await Promise.all([getT(), findShop(params)]);
  const path = `/rueckgabefrist/${shop.slug}` as const;
  const title = t("Return period at {shop}: {n} days", { shop: shop.name, n: shop.windowDays });
  const description = `${lead(shop, t)} ${t("With source, exceptions and a calculator for your last day.")}`;
  return {
    title,
    description,
    alternates: languageAlternates(path, t.language),
    openGraph: { title, description, url: localPath(path, t.language), images: shareImage(t.language) },
  };
}

const lead = (shop: CheckedShop, t: Translate) =>
  t(SHOP_LEAD[shop.basis] ?? SHOP_LEAD.delivery!, { shop: shop.name, n: shop.windowDays });

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid gap-x-8 gap-y-1 border-b py-4 sm:grid-cols-[13rem_minmax(0,1fr)]">
    <dt className="text-muted">{label}</dt>
    <dd className="grid gap-1">{children}</dd>
  </div>
);

export default async function ShopPage({ params, searchParams }: PageProps<"/rueckgabefrist/[shop]">) {
  const [t, shop, query] = await Promise.all([getT(), findShop(params), searchParams]);
  const today = todayIn("Europe/Berlin");
  const date = (day: string) => formatDate(day, t.language);
  const extensions = currentExtensions(shop, today);
  return (
    <div className={`${wrap} pt-6 sm:pt-10`}>
      <p className="text-sm">
        <Link
          href={localPath("/rueckgabefrist", t.language)}
          className="text-muted underline underline-offset-4 hover:text-ink"
        >
          {t("All shops")}
        </Link>
      </p>
      <h1 className={`${pageTitle} mt-4`}>
        {t("Return period at {shop}: {n} days", { shop: shop.name, n: shop.windowDays })}
      </h1>
      <p className="mt-5 max-w-[38rem] text-lg text-muted">
        {lead(shop, t)} {shop.windowDays > 14 ? t("That is longer than the 14 days the law gives you.") : ""}
      </p>
      <section className="mt-10 pb-12 sm:pb-16">
        <h2 className={`${h2} mb-6`}>{t("Work out your last day")}</h2>
        <DeadlineForm shops={[shop]} fixed start={readStart(query, today, shop.slug)} today={today} />
      </section>
      <section className="border-t py-10 sm:py-14">
        <h2 className={h2}>{t("What applies at {shop}", { shop: shop.name })}</h2>
        <dl className="mt-5 max-w-[52rem]">
          <Fact label={t("Period")}>
            <p className="font-medium">
              {t(COUNTED_FROM[shop.basis] ?? COUNTED_FROM.delivery!, { n: shop.windowDays })}
            </p>
            {shop.basis === "dispatch" && (
              <p className="text-muted">
                {t("You rarely know the day of dispatch. To be safe, we count from the order date.")}
              </p>
            )}
          </Fact>
          <Fact label={t("Exceptions")}>
            <p>{shop.note ? t.known(shop.note) : t("We noted none. The shop's page counts.")}</p>
          </Fact>
          {extensions.map((p) => (
            <Fact key={`${p.countedOn}${p.from}`} label={t("Longer for a while")}>
              <p>
                {p.until
                  ? t(
                      p.countedOn === "order"
                        ? "Orders from {from} to {to}: back until {until}."
                        : "Deliveries from {from} to {to}: back until {until}.",
                      { from: date(p.from), to: date(p.to), until: date(p.until) },
                    )
                  : t(
                      p.countedOn === "order"
                        ? "Orders from {from} to {to}: {n} days."
                        : "Deliveries from {from} to {to}: {n} days.",
                      { from: date(p.from), to: date(p.to), n: p.days! },
                    )}
              </p>
              <p className="text-sm text-muted">
                {t.rich("Source: {link}, checked on {date}.", {
                  link: <Out href={p.url}>{t("page of {shop}", { shop: shop.name })}</Out>,
                  date: date(p.checkedOn),
                })}
              </p>
            </Fact>
          ))}
          <Fact label={t("Source")}>
            <p>
              <Out href={shop.policyUrl}>{t("page of {shop}", { shop: shop.name })}</Out>
            </p>
            <p className="text-sm text-muted">
              {t(
                "Checked on {date}. The terms may have changed since then. What the shop says about your item counts.",
                {
                  date: date(shop.checkedOn),
                },
              )}
            </p>
          </Fact>
        </dl>
        <p className="mt-5 text-sm text-muted">
          {t("OWNLY AI is independent and has no connection to {shop}.", { shop: shop.name })}
        </p>
      </section>
      <NextStep t={t} />
      <LawNotes t={t} />
    </div>
  );
}
