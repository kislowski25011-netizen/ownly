import { getT } from "@/i18n/server";
import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Meter } from "@/components/ui/bar-chart";
import { Button } from "@/components/ui/button";
import { LifelineDemo } from "@/features/marketing/components/lifeline-demo";
import { Waitlist } from "@/features/marketing/components/waitlist";
import { FAQ } from "@/features/marketing/content";
import { languageAlternates, localPath } from "@/i18n/config";
import type { PlainMessage } from "@/i18n/translate";
import { refundMessage } from "@/features/returns/refund-message";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: { absolute: t("OWNLY AI: everything you buy, finally organized") },
    description: t(
      "One place for orders, return deadlines, refunds, invoices and warranties. No inbox access needed. Made for online shoppers in Germany and Europe.",
    ),
    alternates: languageAlternates("/", t.language),
    openGraph: {
      title: `${t("Everything you buy.")} ${t("Finally organized.")}`,
      description: t("Orders, return deadlines, refunds, invoices and warranties in one place."),
      url: localPath("/", t.language),
      siteName: "OWNLY AI",
      type: "website",
      locale: t.language === "de" ? "de_DE" : "en_GB",
      images: [`/share/${t.language}`],
    },
  };
}

const wrap = "mx-auto w-full max-w-[72rem] px-5 sm:px-8";
const h2 = "text-[1.75rem] leading-[1.15] font-semibold tracking-[-0.02em] sm:text-[2.25rem]";

const SCATTERED: [thing: PlainMessage, place: PlainMessage][] = [
  ["The confirmation", "somewhere in your inbox"],
  ["The parcel", "on the carrier's website"],
  ["The return deadline", "in the shop's small print"],
  ["The refund", "hopefully on your bank statement"],
  ["The invoice", "in your downloads folder"],
  ["The warranty", "in a drawer, maybe"],
];
const FEATURES: [title: PlainMessage, text: PlainMessage][] = [
  ["Orders", "Every shop in one list. Search by product, shop or order number, filter by category and date."],
  ["Deliveries", "Several parcels per order, each with its number and a direct link to the carrier's page."],
  ["Returns and refunds", "From “not sent yet” to “money arrived”, with the amount you are still owed."],
  ["Invoices and documents", "PDFs and photos stay attached to the purchase they belong to."],
  [
    "Warranties",
    "Your legal rights, a maker's guarantee and a shop's guarantee are kept apart, because they are not the same.",
  ],
  ["Spending", "What you spent per month and category. A refund is subtracted from the purchase it belongs to."],
];
const PRIVACY: PlainMessage[] = [
  "No inbox access. OWNLY AI only knows what you add.",
  "AI is off until you allow it, and it cannot change your data.",
  "Files are private. Links to them stop working after two minutes.",
  "Your purchases are never sold or used for advertising.",
  "Download everything or delete your account whenever you like.",
];

const STEPS: [title: PlainMessage, text: PlainMessage][] = [
  ["Add what you bought", "Type in the shop, product and price, or upload the invoice. It takes about a minute."],
  [
    "See what needs you",
    "The overview shows only what is due: a return window that closes, a refund that is late, a parcel waiting for pickup.",
  ],
  ["Find it when it matters", "Months later, the invoice and warranty are still attached to the purchase."],
];
const BUDGETS: [name: PlainMessage, text: PlainMessage, ratio: number][] = [
  ["Every month", "€212 of €300", 212 / 300],
  ["Ramadan, 8 February to 9 March", "€96 of €150", 96 / 150],
  ["Summer holiday, 1 to 24 August", "€478 of €500", 478 / 500],
];

export default async function LandingPage() {
  const t = await getT();
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: t.language,
    mainEntity: FAQ.map((f) => ({
      "@type": "Question",
      name: t(f.q),
      acceptedAnswer: { "@type": "Answer", text: t(f.a) },
    })),
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }}
      />

      <section className={`${wrap} pt-12 pb-20 sm:pt-20 sm:pb-28`}>
        <h1 className="text-[2.5rem] leading-[1.03] font-semibold tracking-[-0.035em] sm:text-[4rem] lg:text-[4.75rem]">
          <span className="block">{t("Everything you buy.")}</span>{" "}
          <span className="block">{t("Finally organized.")}</span>
        </h1>
        <p className="mt-6 max-w-[34rem] text-lg text-muted sm:text-xl">
          {t(
            "Shops and carriers lose interest once the parcel is at your door. OWNLY AI keeps going: return deadline, refund, invoice and warranty, together with the order.",
          )}
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button asChild size="lg">
            <Link href="/signup">{t("Create free account")}</Link>
          </Button>
          <span className="text-sm text-muted">{t("No inbox access. No card.")}</span>
        </div>
        <div className="mt-14 sm:mt-20">
          <LifelineDemo />
        </div>
      </section>

      <section className="bg-sunken py-20 sm:py-28">
        <div className={`${wrap} grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-20`}>
          <div>
            <h2 className={h2}>{t("One purchase, six places to look")}</h2>
            <p className="mt-5 max-w-prose text-muted">
              {t(
                "Half of the online shoppers in a German survey have kept something they did not want because returning it was too complicated.",
              )}
            </p>
            <p className="mt-3 text-sm text-muted">
              {t.rich("49% in a {link}, 978 online shoppers aged 16 and over.", {
                link: (
                  <a
                    href="https://www.bitkom.org/Presse/Presseinformation/Rueckgabe-kompliziert-Haelfte-Online-Shopper-behaelt-Produkte"
                    target="_blank"
                    rel="noreferrer noopener"
                    className="underline underline-offset-4 hover:text-ink"
                  >
                    {t("Bitkom survey, 2025")}
                  </a>
                ),
              })}
            </p>
          </div>
          <dl>
            {SCATTERED.map(([thing, place]) => (
              <div
                key={thing}
                className="flex flex-wrap items-baseline justify-between gap-x-6 border-b border-control/30 py-3.5 text-lg first:pt-0"
              >
                <dt className="font-medium">{t(thing)}</dt>
                <dd className="text-muted">{t(place)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section id="how" className={`${wrap} py-20 sm:py-28`}>
        <h2 className={h2}>{t("How it works")}</h2>
        <ol className="mt-10 grid gap-10 md:grid-cols-3">
          {STEPS.map(([title, text], i) => (
            <li key={title}>
              <span
                aria-hidden
                className="grid size-9 place-items-center rounded-full border border-control font-medium"
              >
                {i + 1}
              </span>
              <h3 className="mt-4 text-xl">{t(title)}</h3>
              <p className="mt-2 text-muted">{t(text)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className={`${wrap} pb-20 sm:pb-28`}>
        <h2 className={h2}>{t("What is in it today")}</h2>
        <dl className="mt-10 grid gap-x-16 border-t sm:grid-cols-2">
          {FEATURES.map(([title, text]) => (
            <div key={title} className="border-b py-6">
              <dt className="text-lg font-semibold">{t(title)}</dt>
              <dd className="mt-1 text-muted">{t(text)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="bg-ink py-20 text-canvas sm:py-28">
        <div className={`${wrap} grid items-center gap-12 lg:grid-cols-2 lg:gap-20`}>
          <div>
            <h2 className={h2}>{t("The refund is not forgotten")}</h2>
            <p className="mt-5 max-w-prose opacity-80">
              {t(
                "When you send something back, OWNLY AI remembers the day, the parcel number and the amount. If nothing has arrived after two weeks, it tells you and writes the message to the shop. In German or English, ready to copy.",
              )}
            </p>
          </div>
          <figure className="rounded-xl bg-surface p-6 text-ink sm:p-7">
            <figcaption className="mb-3 text-sm text-muted">{t("Example message")}</figcaption>
            <p lang="de" className="text-sm whitespace-pre-line sm:text-base">
              {refundMessage(
                {
                  shop: "Shop",
                  orderNumber: "4711",
                  products: ["Regenjacke"],
                  sentOn: "9. März",
                  amount: "89,90 €",
                  carrier: "DHL",
                  trackingNumber: null,
                  name: null,
                },
                "de",
              )}
            </p>
          </figure>
        </div>
      </section>

      <section className={`${wrap} grid gap-16 py-20 sm:py-28 lg:grid-cols-2 lg:gap-20`}>
        <div>
          <h2 className={h2}>{t("Ask instead of searching")}</h2>
          <p className="mt-4 max-w-prose text-muted">
            {t("Answers come from your own records and link to them. If something is not saved, OWNLY AI says so.")}
          </p>
          <figure className="mt-8 grid gap-4">
            <figcaption className="text-sm text-muted">{t("Example conversation")}</figcaption>
            <p className="justify-self-end rounded-lg bg-sunken px-4 py-2.5">
              {t("Which purchases can I still return?")}
            </p>
            <p>
              {t(
                "Two of them. The linen shirt from Zalando until 29 December (estimated), and the desk lamp from IKEA until 14 November next year (estimated).",
              )}
            </p>
            <ul className="divide-y rounded-lg border bg-surface">
              <li className="px-4 py-2.5">
                <span className="block font-medium">{t("Linen shirt, white")}</span>
                <span className="text-sm text-muted">{t("Zalando, €49.95")}</span>
              </li>
              <li className="px-4 py-2.5">
                <span className="block font-medium">{t("Desk lamp")}</span>
                <span className="text-sm text-muted">{t("IKEA, €24.99")}</span>
              </li>
            </ul>
          </figure>
        </div>
        <div>
          <h2 className={h2}>{t("A budget that fits your year")}</h2>
          <p className="mt-4 max-w-prose text-muted">
            {t(
              "Set one amount for every month, and another for the weeks that are different. A period can start and end on any day.",
            )}
          </p>
          <figure className="mt-8">
            <figcaption className="mb-4 text-sm text-muted">{t("Example budgets")}</figcaption>
            <ul className="grid gap-6">
              {BUDGETS.map(([name, text, ratio]) => (
                <li key={name}>
                  <p className="mb-2 flex flex-wrap justify-between gap-x-4">
                    <span className="font-medium">{t(name)}</span>
                    <span className="text-muted">{t(text)}</span>
                  </p>
                  <Meter ratio={ratio} label={t(name)} />
                </li>
              ))}
            </ul>
          </figure>
        </div>
      </section>

      <section id="privacy" className="bg-sunken py-20 sm:py-28">
        <div className={`${wrap} grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-20`}>
          <div>
            <h2 className={h2}>{t("Your purchases say a lot about you")}</h2>
            <p className="mt-5 max-w-prose text-muted">
              {t("So OWNLY AI asks for little and tells you exactly what happens with it.")}
            </p>
            <p className="mt-4">
              <Link href={localPath("/privacy", t.language)} className="underline underline-offset-4">
                {t("What is stored, where and for how long")}
              </Link>
            </p>
          </div>
          <ul className="grid gap-4 text-lg">
            {PRIVACY.map((p) => (
              <li key={p} className="flex gap-3">
                <Check aria-hidden className="mt-1 size-5 shrink-0 text-accent" />
                {t(p)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        id="questions"
        className={`${wrap} grid gap-10 py-20 sm:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]`}
      >
        <h2 className={h2}>{t("Questions")}</h2>
        <div className="border-t">
          {FAQ.map((f) => (
            <details key={f.q} className="group border-b">
              <summary className="flex list-none items-center justify-between gap-4 py-4 text-lg font-medium [&::-webkit-details-marker]:hidden">
                {t(f.q)}
                <span aria-hidden className="text-xl text-muted transition-transform duration-200 group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="max-w-prose pb-5 text-muted">{t(f.a)}</p>
            </details>
          ))}
        </div>
      </section>

      <section className={`${wrap} pb-24 sm:pb-32`}>
        <div className="grid gap-10 rounded-xl border bg-surface p-6 sm:p-12 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 className={h2}>{t("Start with your next parcel")}</h2>
            <p className="mt-4 text-muted">{t("Add one order you might send back and see if it helps.")}</p>
            <Button asChild size="lg" className="mt-6">
              <Link href="/signup">{t("Create free account")}</Link>
            </Button>
          </div>
          <div className="lg:border-l lg:pl-16">
            <h3 className="text-xl">{t("Rather wait for the full launch?")}</h3>
            <p className="mt-2 mb-5 text-muted">{t("Leave your address and get one email when it opens.")}</p>
            <Waitlist />
          </div>
        </div>
      </section>
    </>
  );
}
