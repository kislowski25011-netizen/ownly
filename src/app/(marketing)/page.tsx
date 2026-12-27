import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DeliveryDemo } from "@/features/marketing/components/delivery-demo";
import { h2, Out, shareImage, wrap } from "@/features/marketing/components/parts";
import { Waitlist } from "@/features/marketing/components/waitlist";
import { questions } from "@/features/marketing/content";
import { getShopsOrNone } from "@/features/marketing/shop-queries";
import { deliveryDayIsEnough } from "@/features/marketing/shops";
import { writeLetter } from "@/features/returns/letters";
import { REFUND_CHECK_DAYS } from "@/features/returns/refund";
import { languageAlternates, localPath } from "@/i18n/config";
import { getT } from "@/i18n/server";
import type { PlainMessage } from "@/i18n/translate";
import { getAiProvider } from "@/lib/ai";
import { addDays, todayIn } from "@/lib/dates";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: { absolute: t("OWNLY AI: return deadlines, refunds and invoices in one place") },
    description: t(
      "Your parcel is here. OWNLY AI remembers how long you can send it back, which refund is still missing and where the invoice is. No access to your inbox.",
    ),
    alternates: languageAlternates("/", t.language),
    openGraph: {
      title: `${t("Your parcel is here.")} ${t("We'll remember the rest.")}`,
      description: t(
        "OWNLY AI remembers how long you can send it back, which refund is still missing and where the invoice is.",
      ),
      url: localPath("/", t.language),
      siteName: "OWNLY AI",
      type: "website",
      locale: t.language === "de" ? "de_DE" : "en_GB",
      images: shareImage(t.language),
    },
    twitter: { card: "summary_large_image" },
  };
}

const SCATTERED: [thing: PlainMessage, place: PlainMessage][] = [
  ["The confirmation", "somewhere in your inbox"],
  ["The parcel", "on the carrier's website"],
  ["The return deadline", "in the shop's small print"],
  ["The refund", "hopefully on your bank statement"],
  ["The invoice", "in your downloads folder"],
  ["The warranty", "in a drawer, maybe"],
];
const PRIVACY: PlainMessage[] = [
  "No inbox access. OWNLY AI only knows what you add.",
  "AI is off until you allow it.",
  "No ads, no selling your data.",
  "Download or delete everything, whenever you like.",
];

export default async function LandingPage() {
  const [t, all] = await Promise.all([getT(), getShopsOrNone()]);
  const today = todayIn("Europe/Berlin");
  const shops = all.filter((shop) => deliveryDayIsEnough(shop, today));
  const faq = questions(getAiProvider() !== null);
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: t.language,
    mainEntity: faq.map((f) => ({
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

      <section className={`${wrap} pt-7 sm:pt-12`}>
        <h1 className="text-[2.5rem] leading-[2.75rem] font-semibold tracking-[-0.032em] sm:text-[3.5rem] sm:leading-[3.75rem] lg:text-[4.5rem] lg:leading-[4.75rem]">
          <span className="block">{t("Your parcel is here.")}</span>{" "}
          <span className="block">{t("We'll remember the rest.")}</span>
        </h1>
        <p className="mt-5 max-w-[36rem] text-[1.0625rem] leading-[1.625rem] text-muted sm:mt-7 sm:text-[1.1875rem] sm:leading-[1.875rem]">
          {t(
            "OWNLY AI remembers how long you can send it back, which refund is still missing and where the invoice is.",
          )}
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button asChild size="lg" className="max-sm:w-full">
            <Link href="/signup">{t("Create account")}</Link>
          </Button>
          <span className="text-sm text-muted">{t("Free. No access to your inbox.")}</span>
        </div>
      </section>

      <section aria-labelledby="try" className={`${wrap} pt-12 pb-16 sm:pt-16 sm:pb-24`}>
        <h2 id="try" className="mb-5 text-sm font-medium text-muted">
          {t("Try it: when did your last parcel arrive?")}
        </h2>
        <DeliveryDemo
          shops={shops}
          today={today}
          start={(shops.find((s) => s.slug === "zalando") ?? shops[0])?.slug ?? null}
        />
      </section>

      <section className="bg-ink py-16 text-canvas sm:py-24">
        <div className={`${wrap} grid items-center gap-10 lg:grid-cols-2 lg:gap-20`}>
          <div>
            <h2 className={h2}>{t("You sent it back. Where's the money?")}</h2>
            <p className="mt-4 max-w-prose opacity-80">
              {t(
                "OWNLY AI remembers the day, the parcel number and the amount. If the money hasn't come after two weeks, you see it on your overview, with a ready-made message to the shop.",
              )}
            </p>
          </div>
          <figure className="rounded-lg bg-surface p-5 text-ink sm:p-7">
            <figcaption className="mb-3 text-sm text-muted">{t("Example message")}</figcaption>
            <p lang="de" className="text-sm whitespace-pre-line">
              {
                writeLetter("refund", "de", {
                  products: [{ name: "Regenjacke", quantity: 1 }],
                  currency: "EUR",
                  orderNumber: "4711",
                  sentOn: addDays(today, -REFUND_CHECK_DAYS - 2),
                  expectedMinor: 8990,
                }).body
              }
            </p>
          </figure>
        </div>
      </section>

      <section className={`${wrap} grid gap-8 py-16 sm:py-24 lg:grid-cols-2 lg:gap-20`}>
        <div>
          <h2 className={h2}>{t("One purchase, scattered across six places")}</h2>
          <p className="mt-4 max-w-prose text-muted">
            {t(
              "In a German survey, almost half had kept something they didn't want because returning it was too complicated.",
            )}
          </p>
          <p className="mt-3 text-sm text-muted">
            {t.rich("49% in a {link}, 978 online shoppers aged 16 and over.", {
              link: (
                <Out href="https://www.bitkom.org/Presse/Presseinformation/Rueckgabe-kompliziert-Haelfte-Online-Shopper-behaelt-Produkte">
                  {t("Bitkom survey, 2025")}
                </Out>
              ),
            })}
          </p>
        </div>
        <div>
          <dl className="border-t">
            {SCATTERED.map(([thing, place]) => (
              <div key={thing} className="flex flex-wrap items-baseline justify-between gap-x-6 border-b py-3">
                <dt className="font-medium">{t(thing)}</dt>
                <dd className="text-muted">{t(place)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 max-w-prose">
            {t("In OWNLY AI it is one entry: order, parcel, deadline, refund, invoice, warranty and what it cost.")}
          </p>
        </div>
      </section>

      <section id="privacy" className={`${wrap} scroll-mt-4`}>
        <div className="grid gap-8 border-t py-16 sm:py-24 lg:grid-cols-2 lg:gap-20">
          <div>
            <h2 className={h2}>{t("Your purchases say a lot about you")}</h2>
            <p className="mt-4 max-w-prose text-muted">{t("That's why OWNLY AI only asks for what it needs.")}</p>
            <p className="mt-3">
              <Link href={localPath("/privacy", t.language)} className="underline underline-offset-4">
                {t("What is stored, and for how long")}
              </Link>
            </p>
          </div>
          <ul className="grid content-start gap-3">
            {PRIVACY.map((p) => (
              <li key={p} className="flex gap-3">
                <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-accent" />
                {t(p)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="questions" className={`${wrap} scroll-mt-4`}>
        <div className="grid gap-6 border-t py-16 sm:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-20">
          <h2 className={h2}>{t("Questions")}</h2>
          <div className="border-t">
            {faq.map((f) => (
              <details key={f.q} className="group border-b">
                <summary className="flex list-none items-center justify-between gap-4 rounded-sm py-3.5 font-medium [&::-webkit-details-marker]:hidden">
                  {t(f.q)}
                  <span
                    aria-hidden
                    className="text-xl text-muted transition-transform duration-200 group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="max-w-prose pb-5 text-muted">{t(f.a)}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className={wrap}>
        <div className="grid gap-10 border-t py-16 sm:py-24 lg:grid-cols-2 lg:gap-20">
          <div>
            <h2 className={h2}>{t("Start with your next parcel")}</h2>
            <p className="mt-3 text-muted">{t("One order is enough to see if it helps.")}</p>
            <Button asChild size="lg" className="mt-6 max-sm:w-full">
              <Link href="/signup">{t("Create account")}</Link>
            </Button>
          </div>
          <div>
            <h3 className="text-lg font-semibold">{t("Not right now?")}</h3>
            <p className="mt-1 mb-4 text-muted">{t("We'll email you once, when it opens.")}</p>
            <Waitlist />
          </div>
        </div>
      </section>
    </>
  );
}
