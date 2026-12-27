import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Shell } from "@/components/layout/shell";
import { InstallSupport } from "@/features/install/install";
import { getAccount } from "@/features/account/context";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const account = await getAccount();
  if (!account.onboarded) redirect("/welcome");
  return (
    <Shell name={account.name} email={account.email}>
      {children}
      <InstallSupport />
    </Shell>
  );
}
