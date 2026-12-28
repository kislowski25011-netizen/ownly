import Link from "next/link";
import type { ReactNode } from "react";
import { DrawOnce } from "@/components/ui/draw-once";
import type { HorizonRow } from "@/features/overview/horizon";
import { LifelineMorph } from "@/components/ui/lifeline";
import { Line } from "@/components/ui/line";
import type { Account } from "@/features/account/context";
import { OrderLink } from "@/features/orders/components/order-link";
import { drawBetween, reachOf, type Reach } from "@/lib/timeline";
import { cn } from "@/lib/utils";
import type { Figure, Glance } from "../glance";
import { Door } from "./door";
import { Spent } from "./spent";

const ROWS = 3;
const quiet = "underline-offset-4 hover:text-ink hover:underline";

/** The wall with the sentence, and the sheet with the facts in front of it. On a computer both fill the window. */
export function Front({ answer, children }: { answer: ReactNode; children: ReactNode }) {
  return (
    <div data-desk="" className="relative flex flex-col lg:min-h-full lg:justify-between lg:gap-4 lg:p-4">
      <div className="relative -mx-4 -mt-4 px-4 pt-6 pb-52 sm:-mx-6 sm:px-6 lg:static lg:m-0 lg:min-h-0 lg:p-0">
        <Door />
        <div className="door-words relative animate-rise sm:max-w-[min(34rem,43%)] lg:px-6 lg:pt-6 short:pt-2">
          {answer}
        </div>
      </div>
      <div className="relative -mx-4 -mt-8 animate-rise rounded-t-xl bg-surface px-4 pt-6 [animation-delay:120ms] sm:-mx-6 sm:px-6 lg:m-0 lg:rounded-lg lg:px-6 lg:pt-5 lg:pb-4 lg:shadow-raise">
        {children}
      </div>
    </div>
  );
}

/** Everything else the overview says: what ends when, three figures, and one line each for the rest. */
export function Facts({
  rows,
  glance,
  also,
  extra,
  account,
}: {
  rows: HorizonRow[];
  glance: Glance;
  also: { id: string; text: string; href: string }[];
  extra: string | null;
  account: Account;
}) {
  const { t, today } = account;
  const shown = rows.slice(0, ROWS);
  const reach = reachOf(shown, today);
  return (
    <DrawOnce>
      <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-[2.3fr_1fr_1.1fr_1.15fr] 2xl:gap-x-10">
        <section aria-labelledby="ends" className="min-w-0 sm:col-span-2 lg:col-span-1">
          <h2 id="ends" className="flex justify-between gap-3 text-sm text-muted">
            {t("What ends when")}
            {rows.length > ROWS && (
              <Link href="/orders" className={quiet}>
                {t("{n} more", { n: rows.length - ROWS })}
              </Link>
            )}
          </h2>
          {rows.length === 0 && <p className="mt-3">{t("Nothing has a deadline right now.")}</p>}
          <ol className="mt-2 grid gap-0.5">
            {shown.map((row) => (
              <Ends key={row.id} row={row} reach={reach} account={account} />
            ))}
          </ol>
        </section>
        <Big name={t("Deliveries on the way")} href="/tracking" {...glance.deliveries} />
        <Big name={t("Money to come back")} href="/returns" {...glance.money} />
        <Spent periods={glance.periods} extra={extra} />
      </div>
      <dl className="mt-6 grid gap-x-8 gap-y-3 border-t pt-4 text-sm sm:grid-cols-2 lg:mt-4 lg:grid-flow-col lg:grid-cols-none lg:pt-3 xl:gap-x-10">
        {also.length > 0 && (
          <Fact name={t("Also open")}>
            {also.map((a) => (
              <Link key={a.id} href={a.href} className="block truncate underline-offset-4 hover:underline">
                {a.text}
              </Link>
            ))}
          </Fact>
        )}
        {[
          { name: t("What happened"), line: glance.latest },
          { name: t("Documents"), line: glance.documents },
        ].map(
          ({ name, line }) =>
            line && (
              <Fact key={name} name={name}>
                <Link href={line.href} className="block truncate underline-offset-4 hover:underline">
                  {line.text}
                  {line.detail && <span className="text-muted">, {line.detail}</span>}
                </Link>
              </Fact>
            ),
        )}
      </dl>
    </DrawOnce>
  );
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="min-w-0">
    <dt className="text-xs text-muted">{name}</dt>
    <dd>{children}</dd>
  </div>
);

/** One purchase and its date. The line starts with the purchase and ends on the day, a ring means estimated. */
export function Ends({
  row,
  reach,
  account: { t, today },
}: {
  row: HorizonRow;
  reach: Reach;
  account: Pick<Account, "today" | "t">;
}) {
  const inside = (
    <>
      <span className="min-w-0">
        <span className="block truncate font-medium">{row.name}</span>
        <span className="block text-xs text-muted">
          {row.end && row.estimated ? t("{text}, estimated", { text: row.label }) : row.label}
        </span>
      </span>
      <span className="relative h-5" aria-hidden>
        {row.end ? (
          <LifelineMorph orderId={row.orderId ?? row.id} size="small">
            <span className="absolute inset-0 block">
              <Line drawing={drawBetween(row, today, reach)} tone={row.tone} estimated={row.estimated} />
            </span>
          </LifelineMorph>
        ) : null}
      </span>
    </>
  );
  const style = "grid grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] items-center gap-4 rounded-md py-1 text-sm";
  return (
    <li>
      {row.orderId ? (
        <OrderLink id={row.orderId} className={cn(style, "-mx-2 px-2 transition-colors hover:bg-sunken")}>
          {inside}
        </OrderLink>
      ) : (
        <div className={style}>{inside}</div>
      )}
    </li>
  );
}

const Big = ({ name, href, figure, text, more }: Figure & { name: string; href: string }) => (
  <section className="min-w-0">
    <h2 className="text-sm text-muted">
      <Link href={href} className={quiet}>
        {name}
      </Link>
    </h2>
    <p className="mt-1 figure">{figure}</p>
    <p className="mt-2 text-sm">{text}</p>
    {more && <p className="mt-1.5 text-sm text-muted">{more}</p>}
  </section>
);
