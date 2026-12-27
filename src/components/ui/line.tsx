import type { Tone } from "@/features/orders/lifeline";
import type { Drawing } from "@/lib/timeline";
import { cn } from "@/lib/utils";

/** Colours for lines and points. Text uses TONE_TEXT. */
export const MARK: Record<Tone, string> = {
  neutral: "bg-ink",
  accent: "bg-accent-mark",
  transit: "bg-transit-mark",
  warning: "bg-warning-mark",
  danger: "bg-danger-mark",
};
const RING: Record<Tone, string> = {
  neutral: "border-ink",
  accent: "border-accent-mark",
  transit: "border-transit-mark",
  warning: "border-warning-mark",
  danger: "border-danger-mark",
};

/** A ring is an estimated date, a filled point one that someone entered or the carrier gave. */
export const Point = ({ tone, estimated, className }: { tone: Tone; estimated: boolean; className?: string }) => (
  <span
    className={cn(
      "block size-3.5 rounded-full",
      estimated ? cn("border-[3px] bg-canvas", RING[tone]) : MARK[tone],
      className,
    )}
  />
);

/** The day is not known, so there is nothing to fill. */
export const Dashes = ({ vertical, className }: { vertical?: boolean; className?: string }) => (
  <span
    className={cn(
      "block",
      vertical
        ? "w-1 bg-[repeating-linear-gradient(to_bottom,var(--control)_0_4px,transparent_4px_8px)]"
        : "h-1 bg-[repeating-linear-gradient(to_right,var(--control)_0_4px,transparent_4px_8px)]",
      className,
    )}
  />
);

/**
 * One line in the grammar of OWNLY AI: ink is time that has passed, colour is time that is left. It is centred in its
 * parent, runs along the full length of it and is decoration for eyes only: the same facts stand next to it as text.
 */
export function Line({
  drawing,
  tone,
  estimated,
  vertical,
  today = true,
}: {
  drawing: Drawing;
  tone: Tone;
  estimated: boolean;
  vertical?: boolean;
  /** The mark for today. The horizon draws one through all rows instead. */
  today?: boolean;
}) {
  const { passed, rest, unknown, point, late } = drawing;
  const place = ({ from, to }: { from: number; to: number }) =>
    vertical ? { top: `${from}%`, height: `${to - from}%` } : { left: `${from}%`, width: `${to - from}%` };
  const bar = cn("absolute", "rounded-full", vertical ? "left-1/2 -ml-0.5 w-1" : "top-1/2 -mt-0.5 h-1");
  return (
    <span aria-hidden className="absolute inset-0 block">
      {passed && <span className={cn(bar, "bg-ink")} style={place(passed)} />}
      {unknown && (
        <span className={bar} style={place(unknown)}>
          <Dashes vertical={vertical} className={vertical ? "h-full" : "w-full"} />
        </span>
      )}
      {rest && (
        <span
          className={cn(
            bar,
            MARK[tone],
            vertical ? "animate-draw-down" : "animate-draw",
            // Drawn from today outwards, also when the date lies behind.
            vertical ? (late ? "origin-bottom" : "origin-top") : late ? "origin-right" : "origin-left",
          )}
          style={place(rest)}
        />
      )}
      {today && (
        <span
          className={cn(
            "absolute bg-ink",
            vertical ? "left-1/2 -mt-px -ml-2.5 h-0.5 w-5" : "top-1/2 -mt-2.5 -ml-px h-5 w-0.5",
          )}
          style={vertical ? { top: `${drawing.today}%` } : { left: `${drawing.today}%` }}
        />
      )}
      {point !== null && (
        <span
          className={cn(
            "absolute animate-mark",
            vertical ? "left-1/2 -mt-[7px] -ml-[7px]" : "top-1/2 -mt-[7px] -ml-[7px]",
          )}
          style={vertical ? { top: `${point}%` } : { left: `${point}%` }}
        >
          <Point tone={tone} estimated={estimated} />
        </span>
      )}
    </span>
  );
}
