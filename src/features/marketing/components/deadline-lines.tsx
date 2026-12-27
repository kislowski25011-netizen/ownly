"use client";

import type { ReactNode } from "react";
import { useT } from "@/i18n/client";
import { addDays, type IsoDate } from "@/lib/dates";
import { formatDate, formatDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isVisible, position, VIEW_DAYS, type DeadlineCheck } from "../shops";

type Tone = "accent" | "warning" | "transit" | "neutral";
const LINE: Record<Tone, string> = {
  accent: "bg-accent-mark",
  warning: "bg-warning-mark",
  transit: "bg-transit-mark",
  neutral: "bg-control",
};
const RING: Record<Tone, string> = {
  accent: "border-accent-mark",
  warning: "border-warning-mark",
  transit: "border-transit-mark",
  neutral: "border-control",
};
const TEXT: Record<Tone, string> = {
  accent: "text-accent",
  warning: "text-warning",
  transit: "text-transit",
  neutral: "text-muted",
};

/** One line on the shared axis. Ink is time that has passed, colour is time that is left, a ring is an estimated end. */
function Line({ from, to, today, tone }: { from: IsoDate; to: IsoDate; today: IsoDate; tone: Tone }) {
  const at = (day: IsoDate) => position(day, today);
  const passed = from < today ? { left: at(from), width: at(to < today ? to : today) - at(from) } : null;
  const left =
    to > today ? { left: at(from > today ? from : today), width: at(to) - at(from > today ? from : today) } : null;
  const percent = (v: { left: number; width: number }) => ({ left: `${v.left}%`, width: `${v.width}%` });
  return (
    <>
      {passed && <span className="absolute top-[calc(50%-2px)] h-1 rounded-full bg-ink" style={percent(passed)} />}
      {left && (
        <span className={cn("absolute top-[calc(50%-2px)] h-1 rounded-full", LINE[tone])} style={percent(left)} />
      )}
      {isVisible(to, today) && (
        <span
          className={cn(
            "absolute top-[calc(50%-7px)] -ml-[7px] size-3.5 rounded-full border-[3px] bg-canvas",
            RING[tone],
          )}
          style={{ left: `${at(to)}%` }}
        />
      )}
    </>
  );
}

type Entry = { key: string; label: string; value: string; note: string; tone: Tone; line: [IsoDate, IsoDate] | null };

const GRID = "sm:grid sm:grid-cols-[11rem_minmax(0,1fr)_13rem] sm:gap-x-6 lg:grid-cols-[15rem_minmax(0,1fr)_15rem]";

/** What one delivery day means, as words with a drawing. The words carry everything, the drawing is not read out. */
export function DeadlineLines({
  check,
  deliveredOn,
  today,
  slider,
  withLegal,
}: {
  check: DeadlineCheck;
  deliveredOn: IsoDate;
  today: IsoDate;
  /** Stands under the lines, on the same axis. */
  slider?: { label: ReactNode; control: ReactNode; value: string };
  /** Shows the 14 days from the law as a line of their own. */
  withLegal?: boolean;
}) {
  const t = useT();
  const locale = t.language;
  const { window, legalUntil, refundBy, rights } = check;
  const date = (day: IsoDate) => formatDate(day, locale);
  const until = (day: IsoDate) =>
    day < today ? t("ended on {date}", { date: date(day) }) : t("until {date}", { date: date(day) });
  const entries: Entry[] = [];
  if (window.deadline)
    entries.push({
      key: "return",
      label: t("Send it back"),
      value: until(window.deadline),
      note: window.state === "passed" ? t("You can still ask the shop.") : t("Your return window"),
      tone: window.state === "passed" ? "neutral" : window.state === "due_soon" ? "warning" : "accent",
      line: [deliveredOn, window.deadline],
    });
  if (withLegal && legalUntil)
    entries.push({
      key: "legal",
      label: t("Withdraw by law"),
      value: until(legalUntil),
      note: t("Tell the shop. Just sending it back is not enough."),
      tone: legalUntil < today ? "neutral" : "accent",
      line: [deliveredOn, legalUntil],
    });
  if (refundBy)
    entries.push({
      key: "refund",
      label: t("Get your money"),
      value: t("usually by {date}", { date: date(refundBy) }),
      note: t("If it goes back today"),
      tone: "transit",
      line: [today, refundBy],
    });
  if (rights)
    entries.push({
      key: "rights",
      label: t("If it breaks"),
      value: rights.over
        ? t("probably until {date}", { date: date(rights.endsOn) })
        : t("at least until {date}", { date: date(rights.endsOn) }),
      note: t("Your rights against the shop"),
      tone: rights.over ? "neutral" : "accent",
      line: [deliveredOn, rights.endsOn],
    });
  const drawn = entries.length > 0 && isVisible(deliveredOn, today);
  const line = "relative col-start-2 row-span-2 row-start-1 h-9 sm:h-auto";
  const now = <span className="absolute inset-y-0 left-1/2 -ml-px w-0.5 bg-ink" />;

  return (
    <div>
      {drawn && (
        <div aria-hidden className={cn(GRID, "text-xs text-muted")}>
          <div className="relative col-start-2 h-7">
            {[-4, -2, 2, 4].map((weeks) => (
              <span
                key={weeks}
                className="absolute -translate-x-1/2 whitespace-nowrap"
                style={{ left: `${50 + (weeks * 7 * 50) / VIEW_DAYS}%` }}
              >
                {formatDay(addDays(today, weeks * 7), locale)}
              </span>
            ))}
            <span className="absolute left-1/2 -translate-x-1/2 font-semibold text-ink">{t("Today")}</span>
          </div>
        </div>
      )}
      <dl>
        {entries.map((entry) => (
          <div
            key={entry.key}
            className={cn(GRID, "grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 max-sm:py-2 sm:min-h-16")}
          >
            <dt className="font-medium sm:col-start-1 sm:self-end">{entry.label}</dt>
            <dd
              className={cn(
                "text-right font-medium sm:col-start-3 sm:row-span-2 sm:row-start-1 sm:self-center",
                TEXT[entry.tone],
              )}
            >
              {entry.value}
            </dd>
            <dd className="text-xs text-muted max-sm:col-span-2 sm:col-start-1">{entry.note}</dd>
            {drawn && (
              <dd aria-hidden className={cn(line, "max-sm:col-span-2 max-sm:col-start-1 max-sm:row-start-auto")}>
                {entry.line && <Line from={entry.line[0]} to={entry.line[1]} today={today} tone={entry.tone} />}
                {now}
              </dd>
            )}
          </div>
        ))}
      </dl>
      {slider && (
        <div className={cn(GRID, "grid items-center max-sm:mt-3 noscript:hidden")}>
          <div className="max-sm:order-2">{slider.label}</div>
          <div className="relative h-11">
            <span aria-hidden className="absolute top-[calc(50%-2px)] h-1 w-1/2 bg-track" />
            {slider.control}
          </div>
          <p aria-hidden className="text-sm text-muted max-sm:hidden sm:text-right">
            {slider.value}
          </p>
        </div>
      )}
    </div>
  );
}
