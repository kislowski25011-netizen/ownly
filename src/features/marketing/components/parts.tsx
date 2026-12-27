import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { Language } from "@/i18n/config";
import type { PlainMessage, Translate } from "@/i18n/translate";
import { cn } from "@/lib/utils";

export const wrap = "mx-auto w-full max-w-[76rem] px-4 sm:px-6 lg:px-8";
export const h2 =
  "text-[1.875rem] leading-[2.125rem] font-semibold tracking-[-0.03em] text-balance sm:text-[2.75rem] sm:leading-[3rem]";
export const pageTitle =
  "text-[2.125rem] leading-[1.1] font-semibold tracking-[-0.028em] text-balance break-words hyphens-auto sm:text-[3rem]";

export const Out = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-ink">
    {children}
  </a>
);

const law = (section: string) => `https://www.gesetze-im-internet.de/bgb/__${section}.html`;
const RULES: { text: PlainMessage; section: string }[] = [
  {
    text: "For most online purchases you can withdraw within 14 days of delivery. The day of delivery does not count.",
    section: "355",
  },
  {
    text: "Tell the shop clearly that you withdraw. You do not need a reason, but just sending it back is not enough.",
    section: "355",
  },
  {
    text: "If the last day is a Saturday, Sunday or public holiday, the next working day counts.",
    section: "193",
  },
  {
    text: "After that the shop usually has 14 days to refund you, but may wait for the goods or your proof of postage.",
    section: "357",
  },
  {
    text: "Some things are excluded, such as made-to-measure items, perishable food and opened hygiene products.",
    section: "312g",
  },
  {
    text: "If new goods are defective, you usually have rights against the seller for at least 2 years from delivery, first to repair or replacement.",
    section: "476",
  },
];

/** The general rules in Germany, each with the section it comes from. Not legal advice, and it says so. */
export function LawNotes({ t }: { t: Translate }) {
  return (
    <section className="border-t py-10 sm:py-14">
      <h2 className={h2}>{t("What the law gives you")}</h2>
      <ul className="mt-6 max-w-[44rem]">
        {RULES.map(({ text, section }) => (
          <li key={text} className="flex flex-wrap justify-between gap-x-6 border-b py-3">
            <span className="min-w-0 basis-[32rem]">{t(text)}</span>
            <span className="text-sm text-muted">
              <Out href={law(section)}>{t("Section {n} BGB", { n: section })}</Out>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-4 max-w-prose text-sm text-muted">
        {t("These are the general rules in Germany, not legal advice. Your purchase can be different.")}
      </p>
    </section>
  );
}

/** One step on: the same date, but kept. */
export function NextStep({ t, className }: { t: Translate; className?: string }) {
  return (
    <section className={cn("border-t py-10 sm:py-14", className)}>
      <h2 className={h2}>{t("Do you want to keep this date?")}</h2>
      <p className="mt-3 max-w-[36rem] text-muted">
        {t(
          "In OWNLY AI you save the order once. The deadline, the refund and the invoice then stay with it, and your overview shows what is due next.",
        )}
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Button asChild size="lg" className="max-sm:w-full">
          <Link href="/signup">{t("Create account")}</Link>
        </Button>
        <span className="text-sm text-muted">{t("Free. No access to your inbox.")}</span>
      </div>
    </section>
  );
}

export const shareImage = (language: Language) => [{ url: `/share/${language}`, width: 1200, height: 630 }];
