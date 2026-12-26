import { getT } from "@/i18n/server";
import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";

export default async function NotFound() {
  const t = await getT();
  return (
    <main className="mx-auto grid min-h-dvh max-w-lg content-center justify-items-start gap-3 px-6">
      <Logo className="mb-6" />
      <h1 className="text-2xl">{t("Page not found")}</h1>
      <p className="text-muted">{t("The address may be mistyped, or the page has moved.")}</p>
      <Button asChild>
        <Link href="/">{t("Go to the start page")}</Link>
      </Button>
    </main>
  );
}
