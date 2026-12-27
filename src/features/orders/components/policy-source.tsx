import type { Account } from "@/features/account/context";
import { formatDate } from "@/lib/format";
import type { Order } from "../queries";

/** Where a shared return period comes from, and what it leaves out. */
export function PolicySource({
  retailer,
  account: { t, locale },
}: {
  retailer: Order["retailer"];
  account: Pick<Account, "t" | "locale">;
}) {
  return (
    <div className="mt-1 grid gap-1 text-sm text-muted">
      {retailer.policyNote && <p>{t.known(retailer.policyNote)}</p>}
      {retailer.policyUrl && retailer.checkedOn ? (
        <p>
          {t.rich("Read on the {link} on {date}.", {
            link: (
              <a
                href={retailer.policyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-line underline-offset-4 hover:decoration-current"
              >
                {t("shop's own page")}
              </a>
            ),
            date: formatDate(retailer.checkedOn, locale),
          })}
        </p>
      ) : (
        <p>{t("Source: {source}. Not confirmed with the shop.", { source: t.known(retailer.policySource ?? "") })}</p>
      )}
    </div>
  );
}
