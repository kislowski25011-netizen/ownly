import { Check, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Book } from "@/features/marketing/components/book";
import { DeliveryDemo } from "@/features/marketing/components/delivery-demo";
import { EXAMPLE, exampleValues } from "@/features/marketing/components/example";
import { Film } from "@/features/marketing/components/film";
import { Gather } from "@/features/marketing/components/gather";
import { h2, Out, shareImage, wrap } from "@/features/marketing/components/parts";
import { ScrollReveal } from "@/features/marketing/components/react-bits/scroll-reveal";
import { Scroll } from "@/features/marketing/components/scroll";
import { DoorstepPhoto, Evening, Waiting } from "@/features/marketing/components/story";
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
  const example = exampleValues(t);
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

      <Scroll />
      <Film
        values={{ return: example.deadline, refund: example.price, invoice: example.invoice, warranty: example.rights }}
        example={t("Example: {product}, {price}", { product: EXAMPLE.name, price: example.price })}
      />

      <section className={`${wrap} py-24 sm:py-40`}>
        <ScrollReveal className="text-[clamp(1.875rem,4.6vw,4.25rem)] leading-[1.12] font-semibold tracking-[-0.035em]">
          {t(
            "Buying takes a minute. After that you watch the deadline, look for the invoice and wait for your money. OWNLY AI does the remembering.",
          )}
        </ScrollReveal>
      </section>

      <section aria-labelledby="try" className={`${wrap} pb-24 sm:pb-40`}>
        <h2 id="try" className={h2}>
          {t("Try it: when did your last parcel arrive?")}
        </h2>
        <div className="mt-6 rounded-xl bg-surface p-4 shadow-raise sm:mt-9 sm:p-8 lg:p-10">
          <DeliveryDemo
            shops={shops}
            today={today}
            start={(shops.find((s) => s.slug === "zalando") ?? shops[0])?.slug ?? null}
          />
        </div>
      </section>

      <DoorstepPhoto t={t}>{t("The box is gone. The deadline is still running.")}</DoorstepPhoto>

      <section className={`${wrap} pt-10 sm:pt-20`}>
        <Gather
          t={t}
          name={
            <p className="flex items-baseline justify-between gap-4">
              <span className="text-xl font-semibold tracking-[-0.015em]">{EXAMPLE.name}</span>
              <span className="text-sm text-muted">{t("Example")}</span>
            </p>
          }
          values={{
            order: example.price,
            parcel: example.arrived,
            return: example.deadline,
            refund: t("not asked for"),
            invoice: example.invoice,
            warranty: example.rights,
          }}
        >
          <h2 className={h2}>{t("One purchase, scattered across six places")}</h2>
          <p className="mt-5 max-w-[34rem] text-lg text-muted">
            {t("In OWNLY AI it is one entry: order, parcel, deadline, refund, invoice, warranty and what it cost.")}
          </p>
          <p className="mt-5 max-w-[34rem] text-sm text-muted">
            {t(
              "In a German survey, almost half had kept something they didn't want because returning it was too complicated.",
            )}{" "}
            {t.rich("49% in a {link}, 978 online shoppers aged 16 and over.", {
              link: (
                <Out href="https://www.bitkom.org/Presse/Presseinformation/Rueckgabe-kompliziert-Haelfte-Online-Shopper-behaelt-Produkte">
                  {t("Bitkom survey, 2025")}
                </Out>
              ),
            })}
          </p>
        </Gather>
      </section>

      <Book
        hint={t("Click to turn the page, drag to turn the book")}
        label={t("What comes with a purchase")}
        title={t("What you buy along with everything")}
        steps={[
          {
            word: t("Send back"),
            value: example.deadline,
            note: t("Example, estimated"),
            text: t("You see how many days are left, and whether the date is certain or estimated."),
          },
          {
            word: t("Money back"),
            value: example.price,
            note: t("Example"),
            text: t("Nothing after two weeks? Then it is on your overview."),
          },
          {
            word: t("Invoice||big word"),
            value: example.invoice,
            note: t("Example"),
            text: t("It is stored with the purchase and not somewhere in your downloads."),
          },
          {
            word: t("If it breaks||big word"),
            value: example.rights,
            note: t("Example, usual rule in Germany"),
            text: t("You see how long you still have rights against the shop."),
          },
        ]}
      />

      <Waiting
        title={t("You sent it back. Where's the money?")}
        letter={
          <figure className="rounded-lg bg-surface p-5 text-ink shadow-float sm:p-8">
            <figcaption className="mb-4 border-b pb-3 text-sm text-muted">{t("Example message")}</figcaption>
            <p lang="de" className="whitespace-pre-line">
              {
                writeLetter("refund", "de", {
                  products: [{ name: EXAMPLE.name, quantity: 1 }],
                  currency: "EUR",
                  orderNumber: "4711",
                  sentOn: addDays(today, -REFUND_CHECK_DAYS - 2),
                  expectedMinor: EXAMPLE.minor,
                }).body
              }
            </p>
          </figure>
        }
      >
        <p className="mt-6 max-w-[34rem] text-lg text-night-text">
          {t(
            "OWNLY AI remembers the day, the parcel number and the amount. If the money hasn't come after two weeks, you see it on your overview, with a ready-made message to the shop.",
          )}
        </p>
      </Waiting>

      <section id="privacy" className={`${wrap} scroll-mt-16 py-16 sm:py-28`}>
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-20">
          <div>
            <h2 className={h2}>{t("Your purchases say a lot about you")}</h2>
            <p className="mt-5 max-w-prose text-lg text-muted">
              {t("That's why OWNLY AI only asks for what it needs.")}
            </p>
            <p className="mt-4">
              <Link href={localPath("/privacy", t.language)} className="underline underline-offset-4">
                {t("What is stored, and for how long")}
              </Link>
            </p>
          </div>
          <ul className="grid content-start">
            {PRIVACY.map((p) => (
              <li key={p} className="flex gap-4 border-b py-4 text-lg first:pt-1">
                <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-accent" />
                {t(p)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="questions" className={`${wrap} scroll-mt-16 pb-16 sm:pb-28`}>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-20">
          <h2 className={h2}>{t("Questions")}</h2>
          <div>
            {faq.map((f) => (
              <details key={f.q} className="group border-b first:border-t">
                <summary className="flex list-none items-center justify-between gap-4 rounded-md py-4 text-lg font-medium transition-colors hover:text-accent [&::-webkit-details-marker]:hidden">
                  {t(f.q)}
                  <Plus
                    aria-hidden
                    className="size-5 shrink-0 text-muted transition-transform duration-300 ease-out group-open:rotate-45"
                  />
                </summary>
                <p className="max-w-prose animate-rise pb-6 text-muted">{t(f.a)}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <Evening
        title={t("Start with your next parcel")}
        lead={t("One order is enough to see if it helps.")}
        action={t("Create account")}
      >
        <h3 className="text-xl font-semibold">{t("Not right now?")}</h3>
        <p className="mt-1 mb-5 text-muted">{t("We'll email you once, when it opens.")}</p>
        <Waitlist />
      </Evening>
    </>
  );
}
