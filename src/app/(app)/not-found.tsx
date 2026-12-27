import { getT } from "@/i18n/server";
import Link from "next/link";
import { EmptyParcel } from "@/components/ui/empty-parcel";
import { Button } from "@/components/ui/button";

export default async function NotFound() {
  const t = await getT();
  return (
    <div className="grid max-w-prose justify-items-start gap-3 py-10">
      <EmptyParcel className="mb-3 -ml-5" />
      <h1 className="text-2xl">{t("This record does not exist")}</h1>
      <p className="text-muted">{t("It may have been deleted, or the link belongs to another account.")}</p>
      <Button asChild>
        <Link href="/overview">{t("Go to overview")}</Link>
      </Button>
    </div>
  );
}
