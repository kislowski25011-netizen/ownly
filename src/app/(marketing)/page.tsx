import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { DeliveryDemo } from "@/features/marketing/components/delivery-demo";
import { EXAMPLE, exampleValues } from "@/features/marketing/components/example";
import { Film } from "@/features/marketing/components/film";
import { Gather } from "@/features/marketing/components/gather";
import { Journey } from "@/features/marketing/components/journey";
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
import { formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";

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

/** What people worry about, and how it is. */
const PRIVACY: [PlainMessage, PlainMessage][] = [
  ["Your inbox", "No access. OWNLY AI only knows what you give it."],
  ["The AI", "Off, until you allow it."],
  ["Ads", "None. Your data is not sold."],
  ["Your data", "Download or delete it, whenever you like."],
];

export default async function LandingPage() {
  const [t, all] = await Promise.all([getT(), getShopsOrNone()]);
  const today = todayIn("Europe/Berlin");
  const shops = all.filter((shop) => deliveryDayIsEnough(shop, today));
  const example = exampleValues(t);
  const day = (days: number) => formatDay(addDays(today, days), t.language);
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

      <Journey
        title={t("One purchase, from the warehouse to the repair")}
        example={t("Example: {product}, {price}", { product: EXAMPLE.name, price: example.price })}
        label={t("Stations of a purchase")}
        hint={t("Pull the van back and let go.")}
        stops={[
          {
            at: "warehouse",
            word: t("Ordered"),
            text: t("Enter the purchase once or upload the invoice. Everything that follows stays with it."),
            facts: [
              { label: t("Item"), value: EXAMPLE.name },
              { label: t("Price"), value: example.price },
              { label: t("Order date"), value: day(-3) },
              { label: t("Invoice"), value: example.invoice },
            ],
          },
          {
            at: "road",
            word: t("On the way"),
            text: t("You see the last known status and whether the delivery date is certain or only estimated."),
            facts: [
              { label: t("Handed to the carrier"), value: day(-2) },
              { label: t("Delivery date"), value: t("{date}, estimated", { date: day(0) }) },
              { label: t("Tracking number"), value: t("one tap to copy") },
              { label: t("If it is late"), value: t("message is ready") },
            ],
          },
          {
            at: "home",
            word: t("Arrived"),
            text: t("Now the return window runs. OWNLY AI counts the days, you unpack."),
            facts: [
              { label: t("Delivered"), value: t("{date}, confirmed", { date: day(0) }) },
              { label: t("Send back"), value: example.deadline },
              { label: t("Shop's own rules"), value: t("with source") },
              { label: t("Something missing?"), value: t("message is ready") },
            ],
          },
          {
            at: "shop",
            word: t("Sent back"),
            text: t("The withdrawal is already written for you, and the proof of postage stays with the order."),
            facts: [
              { label: t("Withdrawal"), value: t("sent in time") },
              { label: t("Handed in"), value: day(5) },
              { label: t("Proof of postage"), value: t("photo saved") },
              { label: t("Money expected by"), value: day(5 + REFUND_CHECK_DAYS) },
            ],
          },
          {
            at: "bank",
            word: t("Money back"),
            text: t("Nothing there after two weeks? Then it is on your overview, with the message already written."),
            facts: [
              { label: t("Expected"), value: example.price },
              { label: t("Received"), value: t("{amount} so far", { amount: formatMoney(0, "EUR", t.language) }) },
              { label: t("Open since"), value: day(5) },
              { label: t("Next step"), value: t("ask the shop") },
            ],
          },
          {
            at: "workshop",
            word: t("Broken?"),
            text: t("If you keep it, you still see years later which rights you have and where the invoice is."),
            facts: [
              { label: t("Rights against the shop"), value: example.rights },
              { label: t("Rule"), value: t("usual rule in Germany") },
              { label: t("Manufacturer's warranty"), value: t("with its own date") },
              { label: t("Invoice"), value: example.invoice },
            ],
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
          <dl className="grid content-start">
            {PRIVACY.map(([about, answer]) => (
              <div key={about} className="border-b py-5 first:pt-0 last:border-b-0">
                <dt className="text-2xl font-semibold tracking-[-0.02em]">{t(about)}</dt>
                <dd className="mt-1 text-lg text-muted">{t(answer)}</dd>
              </div>
            ))}
          </dl>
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
