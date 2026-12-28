import type { ReactNode } from "react";
import type { Account } from "@/features/account/context";
import { Stage as Photo, type Thing } from "@/features/orders/components/stage";
import { Hero } from "@/features/way/components/hero";
import { formatDay } from "@/lib/format";
import { DATE_KINDS, type Reading } from "../reading";
import { Hourglass } from "./hourglass";

/** The answer over the whole window, beside an hourglass that holds as much sand as there are days left. */
export function ReturnHero({
  reading,
  product,
  shop,
  things,
  noted,
  children,
  account: { t, locale, today },
}: {
  reading: Reading;
  product: ReactNode;
  shop: string;
  /** The products it is about, for their photos. */
  things: Thing[];
  noted: boolean;
  /** The buttons for what comes next. */
  children: ReactNode;
  account: Pick<Account, "t" | "locale" | "today">;
}) {
  const { glass, kind, estimated, until } = reading;
  return (
    <div className="-mx-4 -mt-4 sm:-mx-6 lg:m-0">
      <Hero
        kind="glass"
        picture={<Hourglass left={glass.left} above={glass.above} below={glass.below} className="lg:rounded-xl" />}
        situation={reading.situation}
        // A day and its month stay on one line.
        title={reading.title.replace(/(\d\.) (?=\p{L})/gu, "$1\u00a0")}
        stops={reading.stops}
        part={reading.part}
        label={reading.situation === "window" ? t("Return window") : t("Way of the return")}
        noted={noted}
      >
        <div className="mt-6 flex max-w-[32rem] items-center gap-4">
          <Photo things={things} size="thumb" className="w-24 shrink-0 sm:w-28" />
          <p className="min-w-0 text-lg text-pretty sm:text-xl">
            <span className="line-clamp-2 font-medium">{product}</span>
            <span className="text-muted">{shop}</span>
          </p>
        </div>
        {kind && kind !== "unknown" && (
          <p className="mt-4 text-muted">
            {kind === "estimate"
              ? t("Expected by {date}, our estimate", { date: formatDay(until!, locale, today) })
              : estimated
                ? t("{kind}, date estimated", { kind: t(DATE_KINDS[kind].name) })
                : t(DATE_KINDS[kind].name)}
          </p>
        )}
        <div className="mt-6">{children}</div>
      </Hero>
    </div>
  );
}
