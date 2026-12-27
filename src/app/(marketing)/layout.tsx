import { getT } from "@/i18n/server";
import Link from "next/link";
import { localPath } from "@/i18n/config";
import { LanguageLink } from "@/components/layout/language-link";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { wrap } from "@/features/marketing/components/parts";
import { getOperator } from "@/lib/operator";

export default async function MarketingLayout({ children }: LayoutProps<"/">) {
  const t = await getT();
  const home = localPath("/", t.language);
  const unknownOperator = getOperator().missing.length > 0;
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-ink px-4 py-2 text-canvas focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t("Skip to content")}
      </a>
      <header className="site-header sticky top-0 z-40 bg-canvas/90 backdrop-blur-lg">
        <div className={`${wrap} flex h-14 items-center justify-between gap-4 sm:h-[4.5rem]`}>
          <Link href={home} className="rounded-md">
            <Logo />
          </Link>
          <nav aria-label={t("Main")} className="flex items-center gap-1 text-sm">
            <Link
              href={localPath("/rueckgabefrist", t.language)}
              className="hidden rounded-md px-3 py-2 text-muted transition-colors hover:bg-sunken hover:text-ink md:block"
            >
              {t("Check a return deadline")}
            </Link>
            <Link
              href={`${home}#privacy`}
              className="hidden rounded-md px-3 py-2 text-muted transition-colors hover:bg-sunken hover:text-ink md:block"
            >
              {t("Privacy")}
            </Link>
            <Link
              href={`${home}#questions`}
              className="hidden rounded-md px-3 py-2 text-muted transition-colors hover:bg-sunken hover:text-ink md:block"
            >
              {t("Questions")}
            </Link>
            <Link href="/login" className="rounded-md px-3 py-2 transition-colors hover:bg-sunken">
              {t("Log in")}
            </Link>
            <Button asChild size="sm" variant="secondary" className="max-sm:hidden">
              <Link href="/signup">{t("Create account")}</Link>
            </Button>
          </nav>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="mt-10">
        <div className={`${wrap} grid gap-6 py-8 text-sm text-muted sm:py-10`}>
          {unknownOperator && (
            <p className="max-w-prose text-ink">
              {t.rich("This is a test version. {link} are still missing.", {
                link: (
                  <Link href={localPath("/impressum", t.language)} className="underline underline-offset-4">
                    {t("The operator's details")}
                  </Link>
                ),
              })}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
            <Logo className="text-base text-ink" />
            <nav aria-label={t("Footer")} className="flex flex-wrap gap-x-5 gap-y-2 [&_a]:py-1">
              <Link href={localPath("/rueckgabefrist", t.language)} className="hover:text-ink">
                {t("Check a return deadline")}
              </Link>
              <Link href={localPath("/privacy", t.language)} className="hover:text-ink">
                {t("Privacy")}
              </Link>
              <Link href={localPath("/impressum", t.language)} className="hover:text-ink">
                {t("Legal notice")}
              </Link>
              <Link href={localPath("/kontakt", t.language)} className="hover:text-ink">
                {t("Contact")}
              </Link>
              <LanguageLink />
            </nav>
          </div>
          <p>{t("Early version. Independent of shops and carriers.")}</p>
        </div>
      </footer>
    </>
  );
}
