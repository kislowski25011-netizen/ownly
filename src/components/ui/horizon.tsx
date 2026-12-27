import Link from "next/link";
import type { Tone } from "@/features/orders/lifeline";
import { OrderLink } from "@/features/orders/components/order-link";
import type { Translate } from "@/i18n/translate";
import type { IsoDate } from "@/lib/dates";
import { formatDay } from "@/lib/format";
import { drawHorizon, horizonWeeks, type Drawing } from "@/lib/timeline";
import { cn } from "@/lib/utils";
import { DrawOnce } from "./draw-once";
import { TONE_TEXT } from "./feedback";
import { Line, Point } from "./line";
import { LifelineMorph } from "./lifeline";

export type HorizonRow = {
  id: string;
  /** Null for an example that leads nowhere. */
  href: string | null;
  /** Set when the row is a whole purchase: then its line grows into the one on the order page. */
  orderId?: string;
  name: string;
  shop: string;
  amount: string | null;
  start: IsoDate | null;
  end: IsoDate | null;
  estimated: boolean;
  tone: Tone;
  label: string;
  /** The label with the full date, for screen readers. */
  spoken: string;
};
type Context = { today: IsoDate; locale: string; t: Translate };

/*
 * Two layouts: one line per purchase from 56rem of room, name above line below that. The text on a line stands behind
 * its point where it fits, otherwise above the line. The widths are the narrowest each layout can get.
 */
const NARROW = 288;
const WIDE = 528;
const textWidth = (label: string) => label.length * 6.9 + 16;

function placeLabel({ point, late, today, unknown }: Drawing, label: string, width: number) {
  const end = unknown || late ? today : (point ?? 100);
  const fits = !unknown && point !== null && ((100 - end) / 100) * width >= textWidth(label);
  if (fits || late) return { above: false, style: { left: `${end}%` } };
  // Right above its end, or from the start of the row when there is no room to the left.
  const target = unknown ? 100 : end;
  return (target / 100) * width >= textWidth(label)
    ? { above: true, style: { right: `${100 - target}%` } }
    : { above: true, style: { left: 0 } };
}

function Label({ row, drawing, wide }: { row: HorizonRow; drawing: Drawing; wide: boolean }) {
  const { above, style } = placeLabel(drawing, row.label, wide ? WIDE : NARROW);
  return (
    <span
      className={cn(
        "absolute animate-mark bg-canvas text-sm font-medium whitespace-nowrap transition-colors group-hover:bg-sunken",
        TONE_TEXT[row.tone],
        wide ? "@max-4xl:hidden" : "@4xl:hidden",
        above ? (wide ? "bottom-1/2 mb-1.5" : "top-0") : cn("ml-2.5 px-1", wide ? "top-1/2 -mt-[11px]" : "top-1"),
      )}
      style={style}
    >
      {row.label}
    </span>
  );
}

function Row({ row, today, weeks }: { row: HorizonRow; today: IsoDate; weeks: { at: number }[] }) {
  const drawing = drawHorizon(row, today);
  const above = placeLabel(drawing, row.label, NARROW).above;
  const line = (
    <span
      className={cn("absolute inset-x-0 block", above ? "top-[15px] h-[30px] @4xl:inset-y-0 @4xl:h-auto" : "inset-y-0")}
    >
      <Line drawing={drawing} tone={row.tone} estimated={row.estimated} today={false} />
    </span>
  );
  const name = [row.name, row.shop, row.amount].filter(Boolean).join(", ");
  const content = (
    <>
      <span className="min-w-0 truncate @4xl:block">
        <span className="font-medium @4xl:block @4xl:truncate">{row.name}</span>
        <span className="text-sm text-muted @max-4xl:before:text-ink @max-4xl:before:content-[',_'] @4xl:block @4xl:truncate @4xl:text-xs">
          {row.shop}
        </span>
      </span>
      <span className="text-right font-medium @4xl:order-last">{row.amount}</span>
      <span
        aria-hidden
        className={cn("relative block self-stretch @max-4xl:col-span-2 @4xl:h-auto", above ? "h-11" : "h-[30px]")}
      >
        {weeks.map((w) => (
          <span key={w.at} className="absolute inset-y-0 w-px bg-line @max-4xl:hidden" style={{ left: `${w.at}%` }} />
        ))}
        <span className="absolute inset-y-0 -ml-px w-0.5 bg-ink" style={{ left: `${drawing.today}%` }} />
        {row.orderId ? (
          <LifelineMorph orderId={row.orderId} size="small">
            {line}
          </LifelineMorph>
        ) : (
          line
        )}
        <Label row={row} drawing={drawing} wide={false} />
        <Label row={row} drawing={drawing} wide />
      </span>
    </>
  );
  const grid =
    "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 pt-2 pb-1.5 @4xl:h-14 @4xl:grid-cols-(--horizon) @4xl:gap-x-6 @4xl:py-0";
  const spoken = `${name}: ${row.spoken}`;
  if (row.href === null)
    return (
      <li className={cn(grid, "text-muted")}>
        <span className="sr-only">{spoken}</span>
        <span aria-hidden className="contents">
          {content}
        </span>
      </li>
    );
  const props = {
    className: cn(
      grid,
      "group -mx-3 rounded-md px-3 transition-colors hover:bg-sunken focus-visible:-outline-offset-2",
    ),
    children: content,
  };
  return (
    <li>
      {row.orderId ? (
        <OrderLink id={row.orderId} label={spoken} {...props} />
      ) : (
        <Link href={row.href} aria-label={spoken} {...props} />
      )}
    </li>
  );
}

/**
 * Five weeks on one axis: what ends when, for every purchase that is still open. Today stands at a fifth of the width,
 * so that late money has a place too. The drawing is hidden from screen readers, who get a list of sentences.
 */
export function Horizon({
  rows,
  context,
  label,
  carrierDates,
  more = 6,
  legend = true,
}: {
  rows: HorizonRow[];
  context: Context;
  label: string;
  /** True when a carrier reported one of the dates. */
  carrierDates?: boolean;
  /** Rows after this many stay folded away. */
  more?: number;
  /** Off when another horizon on the page already explains ring and point. */
  legend?: boolean;
}) {
  const { today, locale, t } = context;
  const weeks = horizonWeeks(today);
  const dated = rows.filter((r) => r.end !== null && drawHorizon(r, today).point !== null);
  const list = (part: HorizonRow[]) => part.map((r) => <Row key={r.id} row={r} today={today} weeks={weeks} />);
  const rest = rows.slice(more);
  return (
    <DrawOnce className="@container [--horizon:14.5rem_minmax(0,1fr)_5.5rem]">
      <div aria-hidden className="grid text-xs text-muted @4xl:grid-cols-(--horizon) @4xl:gap-x-6">
        <div className="relative h-7 @4xl:col-start-2">
          <span className="absolute left-1/5 -translate-x-1/2 font-semibold text-ink">{t("Today")}</span>
          {weeks
            .filter((w) => w.labelled)
            .map((w) => (
              <span key={w.at} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${w.at}%` }}>
                {formatDay(w.date, locale)}
              </span>
            ))}
        </div>
      </div>
      <ol aria-label={label}>{list(rows.slice(0, more))}</ol>
      {rest.length > 0 && (
        <details>
          <summary className="mt-1 flex min-h-10 w-fit items-center text-sm text-muted underline decoration-line underline-offset-4 hover:text-ink">
            {t.count(rest.length, "1 more", "{n} more")}
          </summary>
          <ol aria-label={label} start={more + 1}>
            {list(rest)}
          </ol>
        </details>
      )}
      {legend && dated.length > 0 && (
        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
          {dated.some((r) => r.estimated) && (
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-full border-2 border-muted" />
              {t("estimated")}
            </span>
          )}
          {dated.some((r) => !r.estimated) && (
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-full bg-muted" />
              {carrierDates ? t("date from you or the carrier") : t("date from you")}
            </span>
          )}
        </p>
      )}
    </DrawOnce>
  );
}

/** The line of one purchase at the end of a list row. Same scale in every row, so the column reads like a chart. */
export function MiniHorizon({
  start,
  end,
  estimated,
  tone,
  today,
}: Pick<HorizonRow, "start" | "end" | "estimated" | "tone"> & { today: IsoDate }) {
  return (
    <span aria-hidden className="relative block h-5 w-full">
      <Line drawing={drawHorizon({ start, end }, today)} tone={tone} estimated={estimated} />
    </span>
  );
}
