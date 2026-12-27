import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Shell } from "@/components/layout/shell";
import { InstallSupport } from "@/features/install/install";
import { PageOwner } from "@/features/auth/page-owner";
import { getAccount } from "@/features/account/context";
import { SampleNote } from "@/features/samples/note";
import { ReturnsWaiting } from "@/features/returns/waiting-count";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const account = await getAccount();
  if (!account.onboarded) redirect("/welcome");
  return (
    <Shell
      name={account.name}
      email={account.email}
      note={<SampleNote account={account} />}
      returnsWaiting={
        <Suspense>
          <ReturnsWaiting account={account} />
        </Suspense>
      }
    >
      {children}
      <InstallSupport />
      <PageOwner id={account.userId} />
    </Shell>
  );
}
