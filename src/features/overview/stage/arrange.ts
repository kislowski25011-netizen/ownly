import type { Tone } from "@/features/orders/lifeline";
import type { Item, Period, View } from "../scene";

/**
 * Where every parcel stands in each view. Plain numbers without a browser, so the drawing can be tested: a unit is
 * about the width of one parcel, x goes to the right, z towards the viewer.
 */
export type Spot = {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  turn: number;
  tone: Tone;
  /** 1 takes the colour away. */
  dull: number;
};
export type Sign = {
  id: string;
  x: number;
  y: number;
  z: number;
  kind: "day" | "date" | "group" | "value" | "more";
  text: string;
  /** A second line, such as the sum of a station. */
  sub?: string;
  /** The parcel it belongs to. */
  of?: string;
  /** For a date: worked out by us, or given. */
  estimated?: boolean;
  /** For a date: the lane of its parcel. */
  lane?: number;
};
export type Floor = {
  kind: "bar" | "ring" | "dot" | "dash" | "line" | "pad";
  x: number;
  z: number;
  w: number;
  d: number;
  tone: Tone | "line" | "ink" | "pad";
  alpha: number;
};
/** What has to be in the picture. */
export type Extent = { x0: number; x1: number; z0: number; z1: number; top: number };
export type Arrangement = { spots: Spot[]; signs: Sign[]; floor: Floor[]; extent: Extent };

/** The same parcel is always the same size and stands a little crooked in the same way. */
export function shapeOf(id: string) {
  let seed = 7;
  for (const c of id) seed = (seed * 31 + c.charCodeAt(0)) % 2147483647;
  const part = (n: number) => ((Math.floor(seed / n) % 97) / 96) * 2 - 1;
  return { w: 0.65 + part(1) * 0.08, h: 0.41 + part(97) * 0.07, d: 0.49 + part(9409) * 0.05, turn: part(331) * 0.13 };
}

/** How far a day is on the floor. */
export const DAY = 0.36;
/** Late things stand at most this many days behind today, so that they stay in the picture. */
const PAST = 6;
export const MOST_IN_TIME = 12;
/** Far enough apart for a date between two parcels. */
const LANES = [1.95, -0.7, -3.35];
/** A parcel and the date beside it need this much room. */
const ROOM = 2;

/** How far the time can be moved ahead: to the last known day, at least four weeks and at most a quarter of a year. */
export const reachOf = (items: Item[]) => Math.min(90, Math.max(28, ...items.map((i) => (i.time?.at ?? 0) + 1)));

export const xOfDay = (at: number) => Math.max(-PAST, at) * DAY;

/** The state of a parcel once the time has been moved ahead to this day. */
export function atDay(item: Item, day: number): { tone: Tone; dull: number; over: boolean } {
  const { at, kind } = item.time!;
  if (at === null || at >= day || at < 0) return { tone: item.tone, dull: 0, over: false };
  // A closed window is simply gone. A parcel or money that did not come needs someone.
  return kind === "window" ? { tone: "neutral", dull: 1, over: true } : { tone: "danger", dull: 0, over: true };
}

/** What happens until a day if nothing is changed: the sum of what the parcels show. */
export function untilDay(items: Item[], day: number) {
  const inside = items.filter((i) => i.time!.at !== null && i.time!.at >= 0 && i.time!.at < day);
  const sum = (kind: string) => {
    const list = inside.filter((i) => i.time!.kind === kind);
    const amounts = new Map<string, number>();
    for (const { time } of list) amounts.set(time!.currency, (amounts.get(time!.currency) ?? 0) + time!.minor);
    return { count: list.length, amounts: [...amounts].map(([currency, minor]) => ({ currency, minor })) };
  };
  return {
    windows: sum("window"),
    parcels: sum("parcel"),
    money: sum("money"),
    send: sum("send").count + sum("declare").count,
  };
}

/** The lines on the floor run from the last lane to the days written in front. */
export const floorLines = (back: number) => ({ z: (back + 3.3) / 2 + 0.1, d: (3.3 - back) / 2 - 0.1 });

export function arrangeTime(view: View, weeks: { at: number; text: string }[]): Arrangement {
  const dated = view.items.filter((i) => i.time!.at !== null).slice(0, MOST_IN_TIME);
  const undated = view.items.filter((i) => i.time!.at === null).slice(0, MOST_IN_TIME - dated.length);
  const ends = LANES.map(() => -Infinity);
  const spots: Spot[] = [];
  const signs: Sign[] = [];
  const floor: Floor[] = [];
  const last = reachOf(view.items) * DAY;

  const stand = (item: Item, x: number, lane: number) => {
    const shape = shapeOf(item.id);
    const z = LANES[lane]!;
    spots.push({ id: item.id, x, y: 0, z, ...shape, tone: item.tone, dull: 0 });
    signs.push({ id: `date-${item.id}`, of: item.id, kind: "date", text: item.label, lane, estimated: item.time!.at === null ? undefined : item.time!.estimated, x, y: 0, z: z + shape.d + 0.3 }); // prettier-ignore
  };
  for (const item of dated) {
    // The parcel's middle stands on its day. The front lane is taken first, because it is nearest to the eye.
    const x = xOfDay(item.time!.at!);
    let lane = ends.findIndex((end) => x - end >= ROOM);
    if (lane < 0) lane = ends.indexOf(Math.min(...ends));
    ends[lane] = x;
    stand(item, x, lane);
    const z = LANES[lane]!;
    const [from, to] = x < 0 ? [x, 0] : [0, x];
    if (to - from > 0.05)
      floor.push({ kind: "bar", x: (from + to) / 2, z, w: (to - from) / 2, d: 0.035, tone: item.tone, alpha: 1 });
  }
  // Nobody knows when: they stand in the last lane that has room, at the end of a dashed line.
  undated.forEach((item, i) => {
    const lane = ends.indexOf(Math.min(...ends));
    const x = Math.max(ends[lane]! + ROOM + 0.4, 2.6 + i * 0.2);
    ends[lane] = x;
    stand(item, x, lane);
    floor.push({ kind: "dash", x: x / 2, z: LANES[lane]!, w: x / 2, d: 0.03, tone: "line", alpha: 1 });
  });
  // Only the lanes that are used, so that a few parcels stand large and in the middle.
  const back = Math.min(...spots.map((s) => s.z), LANES[0]!) - 0.65;
  const lines = floorLines(back);
  for (const w of weeks) {
    if (w.at * DAY > last + 1) continue;
    floor.push({ kind: "line", x: w.at * DAY, ...lines, w: 0.012, tone: "line", alpha: 0.55 });
    signs.push({ id: `week-${w.at}`, kind: "day", text: w.text, x: w.at * DAY, y: 0, z: 3.5 });
  }
  signs.push({ id: "now", kind: "day", text: "", x: 0, y: 0, z: 3.5 });
  return { spots, signs, floor, extent: { x0: -PAST * DAY - 0.7, x1: 8.6, z0: back, z1: 4.2, top: 0.8 } };
}

const PER_ROW = 3;
const IN_STATION = 12;
/** Stations two and two, so that the parcels stay large. */
export function arrangeStations(view: View, more: (n: number) => string): Arrangement {
  const across = Math.min(2, view.groups.length);
  const [stepX, stepZ] = [4.75, 4.7];
  const down = Math.ceil(view.groups.length / across);
  const spots: Spot[] = [];
  const signs: Sign[] = [];
  const floor: Floor[] = [];
  view.groups.forEach((group, g) => {
    const x = ((g % across) - (across - 1) / 2) * stepX;
    const z = (Math.floor(g / across) - (down - 1) / 2) * stepZ;
    const items = view.items.filter((i) => i.group === group.id);
    const shown = items.slice(0, IN_STATION);
    floor.push({ kind: "pad", x, z: z - 0.1, w: 2.2, d: 1.5, tone: "pad", alpha: 1 });
    signs.push({ id: `group-${group.id}`, kind: "group", text: group.name, sub: group.figure ?? undefined, x, y: 0, z: z + 1.55 }); // prettier-ignore
    if (items.length > shown.length)
      signs.push({ id: `more-${group.id}`, kind: "more", text: more(items.length - shown.length), x, y: 1.7, z });
    const rows = Math.min(2, Math.ceil(shown.length / PER_ROW));
    shown.forEach((item, i) => {
      const level = Math.floor(i / (PER_ROW * 2));
      const row = Math.floor(i / PER_ROW) % 2;
      const inRow = Math.min(PER_ROW, shown.length - (level * 2 + row) * PER_ROW);
      const shape = shapeOf(item.id);
      const below = level ? shapeOf(shown[i - PER_ROW * 2]!.id).h * 2 : 0;
      spots.push({
        id: item.id,
        ...shape,
        x: x + ((i % PER_ROW) - (inRow - 1) / 2) * 1.44,
        y: below,
        z: z + (rows === 1 ? 0.05 : row === 0 ? 0.6 : -0.75),
        tone: item.tone,
        dull: 0,
      });
    });
  });
  const wide = ((across - 1) / 2) * stepX + 2.3;
  const deep = ((down - 1) / 2) * stepZ;
  return { spots, signs, floor, extent: { x0: -wide, x1: wide, z0: -deep - 1.7, z1: deep + 2.3, top: 1 } };
}

const HIGHEST = 3;
export const MOST_BLOCKS = 14;
/** Every purchase is a parcel, as high as its price. Small ones at the top share one parcel without a name. */
export function arrangeSpending(period: Period): Arrangement {
  const n = period.columns.length;
  const step = n > 6 ? 1.3 : n > 3 ? 1.75 : 2.3;
  const w = n > 6 ? 0.46 : n > 3 ? 0.62 : 0.84;
  const most = Math.max(1, ...period.columns.map((c) => c.minor));
  const spots: Spot[] = [];
  const signs: Sign[] = [];
  const x0 = (-(n - 1) / 2) * step;
  const floor: Floor[] = [{ kind: "line", x: 0, z: 0.75, w: (n / 2) * step, d: 0.02, tone: "line", alpha: 1 }];
  period.columns.forEach((column, c) => {
    const x = x0 + c * step;
    let y = 0;
    const put = (id: string, minor: number, tone: Tone) => {
      const h = ((minor / most) * HIGHEST) / 2;
      const { turn } = shapeOf(id);
      spots.push({ id, x, y, z: 0, w, h, d: 0.5, turn: turn * 0.35, tone, dull: 0 });
      y += h * 2;
    };
    const large = column.blocks.filter((b, i) => i < MOST_BLOCKS && (b.minor / most) * HIGHEST >= 0.12);
    for (const block of large) put(block.id, block.minor, "accent");
    const rest = column.blocks.slice(large.length).reduce((sum, b) => sum + b.minor, 0);
    if (rest > 0) put(`rest-${column.id}`, rest, "neutral");
    signs.push({ id: `month-${column.id}`, kind: "day", text: column.label, x, y: 0, z: 0.95 });
    // Nothing spent is an answer too, but not for days that are still to come.
    if (column.minor > 0 || !column.ahead)
      signs.push({ id: `value-${column.id}`, kind: "value", text: column.amount, x, y, z: 0 });
  });
  const half = (n / 2) * step + 0.3;
  return { spots, signs, floor, extent: { x0: -half, x1: half, z0: -0.7, z1: 1.3, top: HIGHEST + 0.45 } };
}
