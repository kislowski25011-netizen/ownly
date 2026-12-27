import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { EmptyParcel } from "@/components/ui/empty-parcel";
import { Button } from "@/components/ui/button";
import { localPath } from "@/i18n/config";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Page not found") };
}

export default async function NotFound() {
  const t = await getT();
  return (
    <main className="mx-auto grid min-h-dvh max-w-lg content-center justify-items-start gap-3 px-6 py-10">
      <Logo className="mb-6" />
      <EmptyParcel className="mb-3 -ml-5" />
      <h1 className="text-2xl">{t("Page not found")}</h1>
      <p className="text-muted">{t("The address may be mistyped, or the page has moved.")}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Button asChild>
          <Link href={localPath("/", t.language)}>{t("Go to the start page")}</Link>
        </Button>
        <Link href={localPath("/rueckgabefrist", t.language)} className="text-sm underline underline-offset-4">
          {t("Check a return deadline")}
        </Link>
      </div>
    </main>
  );
}
