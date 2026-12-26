import { getT } from "@/i18n/server";
import Link from "next/link";
import { localPath } from "@/i18n/config";
import { LanguageLink } from "@/components/layout/language-link";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";

const wrap = "mx-auto w-full max-w-[72rem] px-5 sm:px-8";

export default async function MarketingLayout({ children }: LayoutProps<"/">) {
  const t = await getT();
  const home = localPath("/", t.language);
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-ink px-4 py-2 text-canvas focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t("Skip to content")}
      </a>
      <header className={`${wrap} flex h-[4.5rem] items-center justify-between gap-4`}>
        <Link href={home} className="rounded-md">
          <Logo />
        </Link>
        <nav aria-label={t("Main")} className="flex items-center gap-1 text-sm">
          <Link href={`${home}#how`} className="hidden rounded-md px-3 py-2 text-muted hover:text-ink md:block">
            {t("How it works")}
          </Link>
          <Link href={`${home}#privacy`} className="hidden rounded-md px-3 py-2 text-muted hover:text-ink md:block">
            {t("Privacy")}
          </Link>
          <Link href={`${home}#questions`} className="hidden rounded-md px-3 py-2 text-muted hover:text-ink md:block">
            {t("Questions")}
          </Link>
          <Link href="/login" className="rounded-md px-3 py-2 hover:bg-sunken">
            {t("Log in")}
          </Link>
          <Button asChild size="sm" className="max-sm:hidden">
            <Link href="/signup">{t("Create account")}</Link>
          </Button>
        </nav>
      </header>
      <main id="main">{children}</main>
      <footer className="border-t">
        <div className={`${wrap} flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-8 text-sm text-muted`}>
          <Logo className="text-base text-ink" />
          <nav aria-label={t("Footer")} className="flex flex-wrap gap-5">
            <Link href={localPath("/privacy", t.language)} className="hover:text-ink">
              {t("Your data")}
            </Link>
            <Link href="/login" className="hover:text-ink">
              {t("Log in")}
            </Link>
            <Link href="/signup" className="hover:text-ink">
              {t("Create account")}
            </Link>
            <LanguageLink />
          </nav>
          <p>{t("Early version. Not affiliated with any shop or carrier.")}</p>
        </div>
      </footer>
    </>
  );
}
