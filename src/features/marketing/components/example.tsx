import type { Translate } from "@/i18n/translate";
import { todayIn } from "@/lib/dates";
import { formatDate, formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { checkDeadline } from "../shops";
import { Parcel } from "./parcel";

/** A made-up purchase, marked as an example wherever it stands. */
export const EXAMPLE = { name: "Regenjacke", minor: 8990 };

/** It arrives today and counts with the same rules as everything else. */
export function exampleValues(t: Translate) {
  const today = todayIn("Europe/Berlin");
  const { window, rights } = checkDeadline(
    null,
    { deliveredOn: today, orderedOn: null, fromBusiness: null },
    { today, t },
  );
  return {
    price: formatMoney(EXAMPLE.minor, "EUR", t.language),
    arrived: t("arrived on {date}", { date: formatDay(today, t.language) }),
    deadline: t("until {date}", { date: formatDate(window.deadline!, t.language) }),
    rights: t("until {date}", { date: formatDate(rights!.endsOn, t.language) }),
    invoice: `${EXAMPLE.name}.pdf`,
  };
}

export function ExampleParcel({ t }: { t: Translate }) {
  const { price, deadline, rights, invoice } = exampleValues(t);
  return (
    <Parcel
      example={t("Example: {product}, {price}", { product: EXAMPLE.name, price })}
      values={{ return: deadline, refund: price, invoice, warranty: rights }}
    />
  );
}
