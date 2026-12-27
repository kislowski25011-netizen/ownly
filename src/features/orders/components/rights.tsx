import type { Account } from "@/features/account/context";
import { looksUsed } from "@/features/returns/rights";
import { formatDate } from "@/lib/format";
import type { Order } from "../queries";

/** What the law usually gives, always as an estimate and always against the shop. Nothing is shown when it is not known. */
export function LegalRights({
  order,
  account,
  heading: Heading = "h3",
}: {
  order: Order;
  account: Account;
  heading?: "h2" | "h3";
}) {
  const { t, locale, today } = account;
  const r = order.rights;
  const day = (d: string) => formatDate(d, locale);
  const shop = order.retailer.name;
  const used = order.items.some((i) => looksUsed(i.name)) && (
    <p>{t("A shorter period can apply to used goods. Add it if you know it.")}</p>
  );
  if (!r) return used ? <div className="grid max-w-prose gap-1 text-sm text-muted">{used}</div> : null;
  return (
    <div className="grid max-w-prose gap-1">
      <Heading className="text-base font-medium">{t("Your legal rights")}</Heading>
      <p>
        {r.over
          ? t("The estimated 2 years ended on {date}. In some cases it is longer.", { date: day(r.endsOn) })
          : t("At least until {date} (estimated)", { date: day(r.endsOn) })}
      </p>
      <div className="grid gap-1 text-sm text-muted">
        <p>
          {t("Counted as 2 years from delivery for new goods from a business. Contact {shop}, not the maker.", {
            shop,
          })}
        </p>
        {!r.over && r.easierProofUntil >= today && (
          <p>
            {t("Until {date}, a defect is usually presumed to have been there from the start.", {
              date: day(r.easierProofUntil),
            })}
          </p>
        )}
        {!r.over && r.easierProofUntil < today && (
          <p>
            {t(
              "The first year ended on {date}. Now you usually have to show that the defect was there from the start.",
              {
                date: day(r.easierProofUntil),
              },
            )}
          </p>
        )}
        {r.onlySomeItems && <p>{t("Does not apply to every item in this order.")}</p>}
        {used}
      </div>
    </div>
  );
}
