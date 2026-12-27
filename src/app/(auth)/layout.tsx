import Link from "next/link";
import { LanguageLink } from "@/components/layout/language-link";
import { Logo } from "@/components/layout/logo";
import { ExampleParcel } from "@/features/marketing/components/example";
import { getT } from "@/i18n/server";

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  const t = await getT();
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:p-2">
      <div className="mx-auto flex w-full max-w-sm flex-col px-5 py-6">
        <header>
          <Link href="/" className="inline-flex rounded-md">
            <Logo />
          </Link>
        </header>
        <main className="my-auto py-10">{children}</main>
        <footer className="text-sm text-muted">
          <LanguageLink />
        </footer>
      </div>
      <aside
        aria-label={t("What OWNLY AI keeps for you")}
        className="hidden content-center rounded-xl bg-frame px-10 py-6 lg:grid"
      >
        <ExampleParcel t={t} />
      </aside>
    </div>
  );
}
