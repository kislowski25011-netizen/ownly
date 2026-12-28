import { daysBetween, type IsoDate } from "@/lib/dates";

/** A period the hourglass runs for: the time to send something back, or to wait for the money. */
export type Period = { from: IsoDate; to: IsoDate };

/** How much of a period is left, 0 to 1. The last day still counts, after it nothing is left. */
export function shareLeft({ from, to }: Period, today: IsoDate) {
  const whole = Math.max(1, daysBetween(from, to) + 1);
  return Math.min(1, Math.max(0, (daysBetween(today, to) + 1) / whole));
}

// The photo of the hourglass is 1500 pixels wide and 2241 high. These are heights in it.
const FULL = 480;
const FUNNEL = { top: 829, neck: 1098, holds: 100 };
const FLOOR = { holds: 55, slope: 165 };

/**
 * Where the sand stands for what is left. Below the straight part the glass is a funnel, and the sand on the ground
 * is a cone. There the same amount changes the height faster, as in a real glass.
 */
export function sandLevels(left: number) {
  const above = FULL * left;
  const below = FULL - above;
  return {
    /** The upper edge of the sand that is left, from the top of the photo. */
    top:
      above >= FUNNEL.holds
        ? FUNNEL.top - (above - FUNNEL.holds)
        : FUNNEL.neck - (FUNNEL.neck - FUNNEL.top) * Math.cbrt(above / FUNNEL.holds),
    /** How far the heap of the photo has to sink. */
    sunk: below >= FLOOR.holds ? FULL - below : FULL - FLOOR.holds + FLOOR.slope * (1 - Math.cbrt(below / FLOOR.holds)),
  };
}
