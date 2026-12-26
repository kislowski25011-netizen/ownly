import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/layout/logo";
import { getAccount } from "@/features/account/context";
import { Onboarding } from "@/features/settings/components/onboarding";

export const metadata: Metadata = { title: "Welcome", robots: { index: false } };

export default async function WelcomePage() {
  const account = await getAccount();
  if (account.onboarded) redirect("/overview");
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 py-6">
      <header>
        <Logo />
      </header>
      <main className="my-auto py-10">
        <Onboarding name={account.name ?? ""} />
      </main>
    </div>
  );
}
