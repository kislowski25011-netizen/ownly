import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { pageTitle, Out, shareImage, wrap } from "@/features/marketing/components/parts";
import { OPERATOR_FIELDS } from "@/features/marketing/content";
import { languageAlternates, localPath } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { getOperator } from "@/lib/operator";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  const title = t("Legal notice");
  const description = t("Who runs OWNLY AI and how to reach them.");
  return {
    title,
    description,
    alternates: languageAlternates("/impressum", t.language),
    openGraph: { title, description, url: localPath("/impressum", t.language), images: shareImage(t.language) },
    // A page that says what is missing has no place in search results.
    robots: getOperator().missing.length ? { index: false } : undefined,
  };
}

const Entry = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid gap-x-8 gap-y-1 border-b py-4 sm:grid-cols-[13rem_minmax(0,1fr)]">
    <dt className="text-muted">{label}</dt>
    <dd className="break-words">{children}</dd>
  </div>
);

export default async function LegalNoticePage() {
  const t = await getT();
  const operator = getOperator();
  const { name, address, email, phone, representative, register, vatId, missing } = operator;
  const extra = [
    [t("Represented by"), representative],
    [t("Phone"), phone],
    [t("Register"), register],
    [t("VAT number"), vatId],
  ].filter((entry): entry is [string, string] => entry[1] !== null);
  return (
    <div className={`${wrap} pt-8 pb-10 sm:pt-14`}>
      <h1 className={pageTitle}>{t("Legal notice")}</h1>
      {missing.length > 0 && (
        <div className="mt-8 max-w-[44rem] rounded-lg bg-warning-soft p-5">
          <h2 className="font-semibold">{t("This legal notice is not complete")}</h2>
          <p className="mt-1">
            {t(
              "OWNLY AI is a test version and not open to the public yet. Before it opens, these details have to be here:",
            )}
          </p>
          <ul className="mt-2 list-disc pl-5">
            {missing.map((field) => (
              <li key={field}>{t(OPERATOR_FIELDS[field])}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-8 text-muted">
        {t.rich("Details about the provider under {link}.", {
          link: <Out href="https://www.gesetze-im-internet.de/ddg/__5.html">{t("section 5 DDG")}</Out>,
        })}
      </p>
      <dl className="mt-3 max-w-[52rem] border-t">
        <Entry label={t("Operator")}>
          {name ?? <Missing>{t("Not given yet")}</Missing>}
          {address.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
          {name && address.length === 0 && <Missing>{t("Address not given yet")}</Missing>}
        </Entry>
        <Entry label={t("Email")}>
          {email ? (
            <a href={`mailto:${email}`} className="underline underline-offset-4">
              {email}
            </a>
          ) : (
            <Missing>{t("Not given yet")}</Missing>
          )}
        </Entry>
        {extra.map(([label, value]) => (
          <Entry key={label} label={label}>
            {value}
          </Entry>
        ))}
      </dl>
      <p className="mt-8">
        <Link href={localPath("/kontakt", t.language)} className="underline underline-offset-4">
          {t("Contact")}
        </Link>
      </p>
    </div>
  );
}

const Missing = ({ children }: { children: ReactNode }) => <span className="block text-warning">{children}</span>;
