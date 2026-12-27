import Link from "next/link";
import { TONE_TEXT } from "@/components/ui/feedback";
import { UploadButton } from "@/features/documents/components/upload";
import { getT } from "@/i18n/server";
import { cn } from "@/lib/utils";
import type { Glance } from "../glance";

const link =
  "inline-flex min-h-9 items-center text-sm font-medium underline decoration-line underline-offset-4 hover:decoration-current";

/** The four things people open an order for, side by side: what stands there, and the way on. */
export async function AtAGlance({ items, orderId }: { items: Glance[]; orderId: string }) {
  const t = await getT();
  return (
    <section aria-label={t("At a glance")} className="mb-10 border-y sm:mb-14">
      <dl className="grid grid-cols-2 lg:grid-cols-4">
        {items.map((x) => (
          <div
            key={x.key}
            className="flex min-w-0 flex-col py-4 pr-4 max-lg:even:border-l max-lg:even:pl-4 max-lg:nth-[n+3]:border-t lg:not-first:border-l lg:not-first:pl-5"
          >
            <dt className="text-sm text-muted">{t(x.label)}</dt>
            <dd className="flex grow flex-col">
              <span className={cn("font-semibold break-words", x.tone !== "neutral" && TONE_TEXT[x.tone])}>
                {x.value}
              </span>
              {x.note && <span className="line-clamp-3 text-sm break-words text-muted">{x.note}</span>}
              <span className="mt-auto pt-2">
                {x.key === "invoice" && !x.open ? (
                  <UploadButton orderId={orderId} label={t("Upload||a file")} small />
                ) : x.open?.newTab ? (
                  <a href={x.open.href} target="_blank" rel="noreferrer" className={link}>
                    {t(x.open.label)}
                  </a>
                ) : (
                  x.open && (
                    <Link href={x.open.href} className={link}>
                      {t(x.open.label)}
                    </Link>
                  )
                )}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
