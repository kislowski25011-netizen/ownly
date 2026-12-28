/** The street as scripts/film/street.py builds it, in metres. */
export const STREET = { long: 108, low: -1.75, high: 8.65 } as const;

/** Where the van stops. It stands a little before each place, so nobody's door is hidden behind it. */
export const STOPS = {
  warehouse: 11.2,
  road: 27,
  town: 45.6,
  home: 53.6,
  shop: 66.9,
  bank: 80.8,
  workshop: 94.4,
} as const;

export type Motion = {
  /** The middle of the van, in metres. */
  x: number;
  speed: number;
  /** How far the body leans back or dips forward, in degrees, and how fast that changes. */
  lean: number;
  swing: number;
};

export type Engine = { most: number; pull: number; brake: number };
/** Drives to a stop in the app. */
export const TOWN: Engine = { most: 19, pull: 9, brake: 8.5 };
/** Follows the scroll position, so it has to keep up. */
export const CHASE: Engine = { most: 70, pull: 60, brake: 26 };

export const standing = (x: number): Motion => ({ x, speed: 0, lean: 0, swing: 0 });
export const isStill = (m: Motion, goal: number) =>
  Math.abs(goal - m.x) < 0.004 && Math.abs(m.speed) < 0.03 && Math.abs(m.lean) < 0.01 && Math.abs(m.swing) < 0.05;

const clamp = (value: number, most: number) => Math.min(most, Math.max(-most, value));

/** One small step of the drive: speeds up, brakes in time, and the body answers like one on springs. */
export function drive(m: Motion, goal: number, seconds: number, engine: Engine): Motion {
  const way = goal - m.x;
  const far = Math.abs(way);
  // As fast as it can still brake from. The last bit is rolled out gently.
  const wanted = Math.sign(way) * Math.min(engine.most, Math.sqrt(2 * engine.brake * far) * 0.94, far * 5);
  const faster = Math.abs(wanted) > Math.abs(m.speed) && Math.sign(wanted) === Math.sign(m.speed || wanted);
  const change = clamp(wanted - m.speed, (faster ? engine.pull : engine.brake * 2.4) * seconds);
  const speed = m.speed + change;
  const arrived = far < 0.004 && Math.abs(speed) < 0.03;
  const force = seconds > 0 ? change / seconds : 0;
  const swing = m.swing + (clamp(-force * 0.17, 1.9) * 95 - m.lean * 95 - m.swing * 8) * seconds;
  return {
    x: arrived ? goal : m.x + speed * seconds,
    speed: arrived ? 0 : speed,
    lean: m.lean + swing * seconds,
    swing,
  };
}

/** A toy car that was pulled back and let go: a spring that shoots past its place once before it rests. */
export function release(m: Motion, goal: number, seconds: number): Motion {
  const force = (goal - m.x) * 26 - m.speed * 4.6;
  const speed = m.speed + force * seconds;
  const swing = m.swing + (clamp(-force * 0.05, 3.2) * 95 - m.lean * 95 - m.swing * 8) * seconds;
  return { x: m.x + speed * seconds, speed, lean: m.lean + swing * seconds, swing };
}

/** The further it is pulled, the harder it gets. */
export const pulled = (metres: number) => Math.sign(metres) * 9 * (1 - Math.exp(-Math.abs(metres) / 9));

/** The left edge of what is shown. The camera never looks past the ends of the street. */
export const lookFrom = (middle: number, wide: number) =>
  wide >= STREET.long ? (STREET.long - wide) / 2 : Math.min(STREET.long - wide, Math.max(0, middle - wide / 2));
