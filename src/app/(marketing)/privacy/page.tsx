import { getT } from "@/i18n/server";
import { languageAlternates } from "@/i18n/config";
import type { Metadata } from "next";
import type { ReactNode } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("Your data"),
    description: t("What OWNLY AI stores, why, where and for how long."),
    alternates: languageAlternates("/privacy", t.language),
  };
}

const Part = ({ id, title, children }: { id?: string; title: string; children: ReactNode }) => (
  <section id={id} className="scroll-mt-8 border-t py-8">
    <h2 className="text-xl">{title}</h2>
    <div className="mt-3 grid gap-3 text-muted [&_strong]:font-medium [&_strong]:text-ink [&_ul]:grid [&_ul]:list-disc [&_ul]:gap-1.5 [&_ul]:pl-5">
      {children}
    </div>
  </section>
);

export default async function PrivacyPage() {
  const t = await getT();
  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-8 sm:py-20">
      <h1 className="text-[2.25rem] leading-tight tracking-[-0.025em]">{t("What happens with your data")}</h1>
      <p className="mt-4 text-lg text-muted">
        {t(
          "This page describes how the software works today. It is a draft and not yet a complete privacy notice: the operator's details, the legal bases and the provider contracts still have to be added and reviewed by a lawyer before public launch.",
        )}
      </p>
      <div className="mt-10">
        <Part title={t("What is stored")}>
          <ul>
            <li>
              <strong>{t("Account:")}</strong>{" "}
              {t(
                "email address, a protected form of your password, first name if you give it, country, currency and time zone.",
              )}
            </li>
            <li>
              <strong>{t("Purchases:")}</strong>{" "}
              {t(
                "shops, products, prices, order and tracking numbers, returns, refunds, warranties, budgets and your notes.",
              )}
            </li>
            <li>
              <strong>{t("Files:")}</strong> {t("the invoices and documents you upload.")}
            </li>
            <li>
              <strong>{t("Conversations:")}</strong>{" "}
              {t("your questions to the assistant and its answers, until you delete them.")}
            </li>
            <li>
              <strong>{t("Security records:")}</strong>{" "}
              {t("when an order, return or document was deleted, without its content.")}
            </li>
            <li>
              <strong>{t("Error reports:")}</strong>{" "}
              {t(
                "when something breaks, the kind of error, the page and the position in our code, for 90 days. Not who you are, what you typed or what you bought.",
              )}
            </li>
          </ul>
          <p>
            {t(
              "Purchases can reveal sensitive things, for example about health or religion. Leave out anything you do not want to store.",
            )}
          </p>
        </Part>
        <Part title={t("What it is used for")}>
          <p>
            {t(
              "To show you your own purchases, work out deadlines, add up spending and answer your questions. It is not sold, not used for advertising and not shared with shops. There are no analytics or advertising cookies. The only cookies keep you logged in and remember your language.",
            )}
          </p>
        </Part>
        <Part id="ai" title={t("What the AI receives")}>
          <p>
            {t("Nothing until you allow it in Settings, and nothing if the server has no AI connection. After that:")}
          </p>
          <ul>
            <li>
              <strong>{t("When you ask a question:")}</strong>{" "}
              {t(
                "the question, the last messages of that conversation, your country and currency, and the records the answer needs. Not your name, email address or files.",
              )}
            </li>
            <li>
              <strong>{t("When you ask to have a document read:")}</strong> {t("that one file.")}
            </li>
          </ul>
          <p>
            {t(
              "The provider is Anthropic in the United States. For the model used by default, Anthropic keeps requests for up to 30 days and does not train on them without permission. You can switch AI off at any time.",
            )}
          </p>
        </Part>
        <Part title={t("How long")}>
          <p>
            {t(
              "Until you delete it. Deleting an order, document or conversation removes it from the live system at once. Deleting your account removes everything that belongs to it. Copies in database backups disappear when those backups expire.",
            )}
          </p>
        </Part>
        <Part title={t("What you can do yourself")}>
          <ul>
            <li>{t("See and correct every record in the app.")}</li>
            <li>{t("Download your records and files in Settings.")}</li>
            <li>{t("Withdraw AI permission in Settings.")}</li>
            <li>{t("Delete your account in Settings.")}</li>
          </ul>
        </Part>
      </div>
    </div>
  );
}
