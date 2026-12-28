import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { pageTitle, shareImage, wrap } from "@/features/marketing/components/parts";
import { languageAlternates, localPath } from "@/i18n/config";
import { getT } from "@/i18n/server";
import type { PlainMessage } from "@/i18n/translate";
import { getOperator } from "@/lib/operator";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  const title = t("Privacy");
  const description = t("What OWNLY AI stores, why and for how long.");
  return {
    title,
    description,
    alternates: languageAlternates("/privacy", t.language),
    openGraph: { title, description, url: localPath("/privacy", t.language), images: shareImage(t.language) },
  };
}

type Item = [name: PlainMessage, text: PlainMessage];
const STORED: Item[] = [
  [
    "Account:",
    "email address, a protected form of your password, first name if you give it, country, currency and time zone.",
  ],
  [
    "Purchases:",
    "shops, products, prices, order and tracking numbers, returns, refunds, warranties, budgets and your notes.",
  ],
  [
    "Messages to shops:",
    "when you sent which kind of message to which address, and whether it worked. The text is not stored, it is in the copy in your mailbox.",
  ],
  [
    "Order emails:",
    "only if you create an address for them: shop, sender, order number, day, amounts, products, tracking number and an attached invoice or credit note, until you accept or remove the entry. Also when the last email arrived. Never the email itself.",
  ],
  ["Files:", "the invoices, documents and product photos you upload."],
  ["Conversations:", "your questions to the assistant and its answers, until you delete them."],
  [
    "Usage counters:",
    "your user ID, the kind of action and the hour or day, for example how many files you uploaded. They limit abuse and cost, and hold no content. After a day they are removed with your next use.",
  ],
  ["AI use:", "if you use AI: when, for what, which model and how much text in tokens. Not the text itself."],
  ["Security records:", "when an order, return or document was deleted, without its content."],
  [
    "Error reports:",
    "when something breaks, the kind of error, the page and the position in our code. Not who you are, what you typed or what you bought. After 90 days without the error, an entry is removed with the next report.",
  ],
  ["Waiting list:", "your email address and language, if you join it. There is no fixed date yet for deleting it."],
];
const DEVICE: Item[] = [
  [
    "Session cookie:",
    "keeps you logged in. Scripts on the page cannot read it. It ends 90 days after your last visit, or when you log out.",
  ],
  ["Language cookie:", "remembers German or English for one year."],
  ["Light or dark:", "your choice stays in the browser's storage until you change it back or clear it."],
  [
    "Order draft:",
    "what you typed into an order and have not saved. It stays on this device for up to 7 days, separate for each account, and is removed when you save or discard it.",
  ],
  ["One page without a connection:", "the browser keeps a page that says you are offline. It holds no purchases."],
];
const OTHERS: Item[] = [
  ["Supabase:", "database, login and files. The database is in Frankfurt am Main."],
  [
    "Email provider:",
    "receives your address and the text when we send you a message, such as a confirmation. Reminders are off until you switch them on, and name the product, the shop and the date.",
  ],
  [
    "Shops:",
    "only when you press “Send email”. Then the shop receives the message you see, your name and your email address, so it can answer you. The email provider carries it.",
  ],
  [
    "Pages of shops:",
    "only when you give the link to a product, or accept an order email that names the shop's own pictures of your products. Then our server opens that address once and loads the photo. The shop sees our server's address, not your name. A link can contain a mark that tells the shop which email or person it belongs to, so for your own links use the public page of the product.",
  ],
  [
    "Receiving service for order emails:",
    "only if you create an address for them. It takes the emails your mailbox passes on and hands them to us. For that it processes the whole email and can keep details such as sender, subject and time for a while. Which service that is will be named here before OWNLY AI opens.",
  ],
  ["DHL:", "only if automatic tracking is set up. Then DHL receives the tracking number."],
  ["Anthropic:", "only if you allow AI, see above."],
];

const Part = ({ id, title, children }: { id?: string; title: string; children: ReactNode }) => (
  <section id={id} className="scroll-mt-8 border-t py-8">
    <h2 className="text-xl font-semibold">{title}</h2>
    <div className="mt-3 grid gap-3 text-muted [&_strong]:font-medium [&_strong]:text-ink [&_ul]:grid [&_ul]:list-disc [&_ul]:gap-2 [&_ul]:pl-5">
      {children}
    </div>
  </section>
);

export default async function PrivacyPage() {
  const t = await getT();
  const { name, address, email } = getOperator();
  const list = (items: Item[]) => (
    <ul>
      {items.map(([title, text]) => (
        <li key={title}>
          <strong>{t(title)}</strong> {t(text)}
        </li>
      ))}
    </ul>
  );
  return (
    <div className={`${wrap} pt-8 pb-10 sm:pt-14`}>
      <div className="max-w-[46rem]">
        <h1 className={pageTitle}>{t("What happens with your data")}</h1>
        <p className="mt-5 text-lg text-muted">
          {t(
            "This page describes how the software works today. It is a draft and not yet a complete privacy notice: the legal bases and the contracts with providers still have to be added and reviewed by a lawyer before OWNLY AI opens to the public.",
          )}
        </p>
        <div className="mt-10">
          <Part title={t("Who is responsible")}>
            {name && email ? (
              <p>
                {[name, ...address].join(", ")}
                {". "}
                <a href={`mailto:${email}`} className="underline underline-offset-4 hover:text-ink">
                  {email}
                </a>
              </p>
            ) : (
              <p>
                {t.rich(
                  "The operator's details are still missing, see {link}. Until they are here, do not enter real purchases.",
                  {
                    link: (
                      <Link
                        href={localPath("/impressum", t.language)}
                        className="underline underline-offset-4 hover:text-ink"
                      >
                        {t("Legal notice")}
                      </Link>
                    ),
                  },
                )}
              </p>
            )}
          </Part>
          <Part title={t("What is stored")}>
            {list(STORED)}
            <p>
              {t(
                "Purchases can reveal sensitive things, for example about health or religion. Leave out anything you do not want to store.",
              )}
            </p>
          </Part>
          <Part title={t("What stays on your device")}>
            {list(DEVICE)}
            <p>{t("There are no analytics or advertising cookies.")}</p>
          </Part>
          <Part title={t("What it is used for")}>
            <p>
              {t(
                "To show you your own purchases, work out deadlines, add up spending and answer your questions. It is not sold and not used for advertising. A shop only receives something when you send it a message yourself.",
              )}
            </p>
          </Part>
          <Part title={t("Reading invoices and order emails")}>
            <p>
              {t(
                "When you choose a PDF or paste an order email, your browser reads it on your device, without AI. The pasted text is not sent anywhere. Only what you save is stored: the order, and the file if you add it.",
              )}
            </p>
          </Part>
          <Part id="mail" title={t("Emails you have passed on")}>
            <p>
              {t(
                "OWNLY AI has no access to your mailbox. You decide with a rule there which emails are passed on, and you can end it at any time.",
              )}
            </p>
            <p>
              {t(
                "Our server reads each email with fixed rules while it arrives, without AI, and then forgets it. Text and subject are not stored or logged, so nobody can look them up later, the operator included. Of the attachments only an invoice or credit note as PDF is kept. It waits with the entry, moves to your documents when you accept it, and is deleted when you remove it. If an email is not about an order, nothing of it is kept but the time.",
              )}
            </p>
            <p>
              {t(
                "The few details that are kept lie in the database like your other purchases. Other people cannot see them. The operator has technical access to the database.",
              )}
            </p>
          </Part>
          <Part id="ai" title={t("What the AI receives")}>
            <p>{t("Nothing until you allow it in Settings and AI is connected. After that:")}</p>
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
          <Part title={t("Who else receives something")}>
            {list(OTHERS)}
            <p>
              {t(
                "The company that runs the website sees technical details of every visit, such as the IP address. Which company that is will be named here before OWNLY AI opens.",
              )}
            </p>
          </Part>
          <Part title={t("How long")}>
            <p>
              {t(
                "Until you delete it. Deleting an order, document or conversation removes it from the live system at once. Deleting your account removes your files, your records and your counters.",
              )}
            </p>
            <p>
              {t(
                "Technical logs of the sign-in service and the host, and copies in database backups, can remain for a time after that. We have not verified for how long.",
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
    </div>
  );
}
