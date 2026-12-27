import { addDays, daysBetween, type IsoDate } from "./dates";

/**
 * Where things stand on a drawn line. One grammar for the horizon, the lists and the lifeline: ink is time that has
 * passed, colour is time that is left. Only dates move the line, so without a date there is nothing to fill.
 */
export type Term = { start: IsoDate | null; end: IsoDate | null };
type Part = { from: number; to: number };
export type Drawing = {
  today: number;
  /** Ink: from the start to today, or to the end when that was earlier. */
  passed: Part | null;
  /** Colour: what is left until the end, or how long the end has been over. */
  rest: Part | null;
  /** Set when the end is not known: from here on the line is dashed. */
  unknown: Part | null;
  /** Null when the end is not known or lies outside of what is drawn. */
  point: number | null;
  late: boolean;
};

/** All positions are percentages of the drawn days. */
export function drawTerm({ start, end }: Term, today: IsoDate, from: IsoDate, days: number): Drawing {
  const at = (date: IsoDate) => (daysBetween(from, date) / Math.max(1, days)) * 100;
  const inside = (n: number) => Math.min(100, Math.max(0, n));
  const part = (a: number, b: number): Part | null =>
    inside(b) > inside(a) ? { from: inside(a), to: inside(b) } : null;
  const now = at(today);
  if (end === null)
    return {
      today: inside(now),
      passed: start ? part(at(start), now) : null,
      rest: null,
      unknown: part(now, 100),
      point: null,
      late: false,
    };
  const target = at(end);
  const late = end < today;
  return {
    today: inside(now),
    passed: start ? part(at(start), Math.min(now, target)) : null,
    rest: late ? part(target, now) : part(now, target),
    unknown: null,
    point: target >= 0 && target <= 100 ? target : null,
    late,
  };
}

/** The whole term from its start to its end, or to today when the end is over. */
export function drawWhole({ start, end }: { start: IsoDate; end: IsoDate }, today: IsoDate): Drawing {
  const last = end > today ? end : today;
  return drawTerm({ start, end }, today, start, daysBetween(start, last));
}

/** The horizon shows five weeks: the last seven days and the next 28. Today stands at a fifth of the width. */
export const PAST_DAYS = 7;
export const AHEAD_DAYS = 28;
export const drawHorizon = (term: Term, today: IsoDate): Drawing =>
  drawTerm(term, today, addDays(today, -PAST_DAYS), PAST_DAYS + AHEAD_DAYS);

/** Days before and after today that a few lines share, so that all their dates fit and today stands in one place. */
export type Reach = { past: number; ahead: number };
export function reachOf(terms: Pick<Term, "end">[], today: IsoDate): Reach {
  const days = terms.flatMap((term) => (term.end ? [daysBetween(today, term.end)] : []));
  const ahead = Math.min(AHEAD_DAYS, Math.max(7, ...days));
  const late = Math.min(AHEAD_DAYS, Math.max(0, ...days.map((d) => -d)));
  return { ahead, past: Math.max(Math.round(ahead / 3), late + 1) };
}
export const drawBetween = (term: Term, today: IsoDate, { past, ahead }: Reach): Drawing =>
  drawTerm(term, today, addDays(today, -past), past + ahead);

/** The Mondays on the horizon. A label too close to "today" or to the edge would touch it. */
export function horizonWeeks(today: IsoDate) {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const weeks: { date: IsoDate; at: number; labelled: boolean }[] = [];
  for (let day = ((8 - weekday) % 7) - 7; day <= AHEAD_DAYS; day += 7) {
    // A week line right beside today would only blur it.
    if (day <= -PAST_DAYS || Math.abs(day) < 3) continue;
    weeks.push({
      date: addDays(today, day),
      at: ((day + PAST_DAYS) / (PAST_DAYS + AHEAD_DAYS)) * 100,
      labelled: day > 5 && day <= AHEAD_DAYS - 3,
    });
  }
  return weeks;
}
