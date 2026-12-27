import type { Metadata } from "next";
import Link from "next/link";
import { pageTitle, shareImage, wrap } from "@/features/marketing/components/parts";
import { languageAlternates, localPath } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { getOperator } from "@/lib/operator";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  const title = t("Contact");
  const description = t("How to reach OWNLY AI, and who helps with what.");
  return {
    title,
    description,
    alternates: languageAlternates("/kontakt", t.language),
    openGraph: { title, description, url: localPath("/kontakt", t.language), images: shareImage(t.language) },
    robots: getOperator().email ? undefined : { index: false },
  };
}

const link = "underline underline-offset-4 hover:decoration-2";

export default async function ContactPage() {
  const t = await getT();
  const { email, phone } = getOperator();
  return (
    <div className={`${wrap} pt-8 pb-10 sm:pt-14`}>
      <h1 className={pageTitle}>{t("Contact")}</h1>
      {email ? (
        <div className="mt-6 text-lg">
          <p className="break-words">
            <a href={`mailto:${email}`} className={link}>
              {email}
            </a>
          </p>
          {phone && <p>{phone}</p>}
        </div>
      ) : (
        <div className="mt-8 max-w-[44rem] rounded-lg bg-warning-soft p-5">
          <h2 className="font-semibold">{t("There is no contact address yet")}</h2>
          <p className="mt-1">
            {t(
              "OWNLY AI is a test version and not open to the public yet. Before it opens, an email address has to be here. Until then nobody can answer you.",
            )}
          </p>
        </div>
      )}
      <dl className="mt-10 max-w-[52rem] border-t [&>div]:grid [&>div]:gap-x-8 [&>div]:gap-y-1 [&>div]:border-b [&>div]:py-4 sm:[&>div]:grid-cols-[13rem_minmax(0,1fr)]">
        <div>
          <dt className="font-medium">{t("Your parcel or your refund")}</dt>
          <dd className="text-muted">
            {t("Write to the shop you bought from. OWNLY AI is independent and cannot see or change your order there.")}
          </dd>
        </div>
        <div>
          <dt className="font-medium">{t("Your password")}</dt>
          <dd className="text-muted">
            {t.rich("You can set a new one yourself: {link}.", {
              link: (
                <Link href="/forgot-password" className={link}>
                  {t("Reset password")}
                </Link>
              ),
            })}
          </dd>
        </div>
        <div>
          <dt className="font-medium">{t("Your data")}</dt>
          <dd className="text-muted">
            {t.rich("Download or delete everything in Settings. What is stored is on the page {link}.", {
              link: (
                <Link href={localPath("/privacy", t.language)} className={link}>
                  {t("Privacy")}
                </Link>
              ),
            })}
          </dd>
        </div>
        <div>
          <dt className="font-medium">{t("Trouble with a shop")}</dt>
          <dd className="text-muted">
            {t(
              "If you are stuck, a consumer advice centre can help, or the European Consumer Centre for shops in other EU countries.",
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}
