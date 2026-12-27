import type { CSSProperties, ReactNode } from "react";
import type { PlainMessage, Translate } from "@/i18n/translate";
import { cn } from "@/lib/utils";
import styles from "./gather.module.css";
import { Loose } from "./loose";

const ROWS: { key: string; thing: PlainMessage; place: PlainMessage; from: Record<`--${string}`, string> }[] = [
  {
    key: "order",
    thing: "The confirmation",
    place: "somewhere in your inbox",
    from: { "--lx": "-210px", "--sx": "-14px", "--ly": "-150px", "--r": "-7deg", "--from": "0%", "--to": "46%" },
  },
  {
    key: "parcel",
    thing: "The parcel",
    place: "on the carrier's website",
    from: { "--lx": "46px", "--sx": "20px", "--ly": "-118px", "--r": "5deg", "--from": "4%", "--to": "50%" },
  },
  {
    key: "return",
    thing: "The return deadline",
    place: "in the shop's small print",
    from: { "--lx": "-120px", "--sx": "-22px", "--ly": "-34px", "--r": "3deg", "--from": "8%", "--to": "54%" },
  },
  {
    key: "refund",
    thing: "The refund",
    place: "hopefully on your bank statement",
    from: { "--lx": "62px", "--sx": "16px", "--ly": "34px", "--r": "-4deg", "--from": "12%", "--to": "58%" },
  },
  {
    key: "invoice",
    thing: "The invoice",
    place: "in your downloads folder",
    from: { "--lx": "-190px", "--sx": "-10px", "--ly": "92px", "--r": "6deg", "--from": "16%", "--to": "62%" },
  },
  {
    key: "warranty",
    thing: "The warranty",
    place: "in a drawer, maybe",
    from: { "--lx": "20px", "--sx": "24px", "--ly": "156px", "--r": "-5deg", "--from": "20%", "--to": "66%" },
  },
];

/** What belongs to one purchase lies in six places. Scrolling brings it together. */
export function Gather({
  t,
  values,
  name,
  children,
}: {
  t: Translate;
  values: Record<string, string>;
  name: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={styles.track}>
      <div data-loose className={cn(styles.pin, "grid items-center gap-10 py-16 lg:grid-cols-2 lg:gap-28")}>
        <div>{children}</div>
        <div className="relative lg:justify-self-end">
          <div
            aria-hidden
            data-sheet
            className={cn(styles.sheet, "absolute -inset-3 rounded-xl bg-surface shadow-float sm:-inset-5")}
          />
          <div className={cn(styles.sheet, "relative mb-2 px-3 py-2")}>{name}</div>
          <Loose className={cn(styles.notes, "relative w-full lg:w-[30rem]")}>
            {ROWS.map(({ key, thing, place, from }) => (
              <div
                key={key}
                className={cn(styles.row, "relative flex min-h-14 items-center justify-between gap-x-4 px-3 py-2")}
                style={from as CSSProperties}
              >
                <dt className="relative shrink-0 font-medium">{t(thing)}</dt>
                <dd className="relative grid items-center text-right">
                  <span className={cn(styles.place, "text-sm text-muted")}>{t(place)}</span>
                  <span className={cn(styles.value, "font-medium")}>{values[key]}</span>
                </dd>
              </div>
            ))}
          </Loose>
        </div>
      </div>
    </div>
  );
}
