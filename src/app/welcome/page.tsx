import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LanguageLink } from "@/components/layout/language-link";
import { Logo } from "@/components/layout/logo";
import { PageOwner } from "@/features/auth/page-owner";
import { getAccount } from "@/features/account/context";
import { Onboarding } from "@/features/settings/components/onboarding";

export const generateMetadata = async (): Promise<Metadata> => ({
  title: (await getT())("Welcome"),
  robots: { index: false },
});

export default async function WelcomePage() {
  const account = await getAccount();
  if (account.onboarded) redirect("/overview");
  return (
    <div className="sm:bg-frame">
      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-5 py-6">
        <header>
          <Logo />
        </header>
        <main className="my-auto rounded-xl bg-canvas py-10 sm:my-8 sm:p-8 sm:shadow-raise">
          <PageOwner id={account.userId} />
          <Onboarding name={account.name ?? ""} />
        </main>
        <footer className="text-sm text-muted">
          <LanguageLink />
        </footer>
      </div>
    </div>
  );
}
