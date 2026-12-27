/**
 * Draws parcels on a white floor: cardboard with folded flaps, tape and a printed label, one sun with real shadows.
 * It knows nothing about purchases. Where each parcel stands is decided in ./arrange.ts.
 */

export type Vec = [number, number, number];

export type ParcelPose = {
  /** Middle of the parcel on the floor. */
  x: number;
  y: number;
  z: number;
  /** Half of the width, height and depth. */
  w: number;
  h: number;
  d: number;
  /** Turned on the floor, in radians. */
  turn: number;
  /** 0 is closed, 1 is wide open. */
  open: number;
  /** 0 is gone, 1 is full size. */
  size: number;
  /** 1 takes the colour away: this one is not meant right now. */
  dull: number;
  /** Colour of the tape, as light. */
  tape: Vec;
  /** Which label of the sheet is stuck on it. */
  label: number;
};

/** Something flat on the floor. "bar" has round ends, "dash" is a line nobody knows the end of. "pad" is a place to stand on. */
export type Mark = {
  kind: "bar" | "ring" | "dot" | "dash" | "line" | "pad";
  x: number;
  z: number;
  /** Half of the width and depth. */
  w: number;
  d: number;
  color: Vec;
  alpha: number;
};

export type Camera = {
  /** What it looks at. */
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  distance: number;
  /** Where that point appears, as a share of half the canvas from its centre. */
  left: number;
  up: number;
};

export type Light = { dark: boolean };

/** Labels stand in a grid on one sheet. */
export const LABEL_COLUMNS = 4;
export const LABEL_ROWS = 8;
export const LABEL_SHAPE = 0.625;
const SHADOW = 2048;
/** Half of the opening angle, as a tangent. A long lens keeps parcels at the edge from leaning. */
const LENS = Math.tan((13 * Math.PI) / 180);
const NEAR = 2;
const FAR = 80;
const THICK = 0.028;
const MARKS = ["bar", "ring", "dot", "dash", "line", "pad"] as const;

const HEAD = `#version 300 es
precision highp float;`;

/** Puts one corner of the cardboard where it belongs. The same for the picture and for the shadow. */
const FOLD = `
layout(location=0) in vec3 share;
layout(location=1) in vec3 extra;
layout(location=2) in vec3 facing;
layout(location=3) in float part;
layout(location=4) in vec4 place;
layout(location=5) in vec4 box;
layout(location=6) in vec4 look;
layout(location=7) in vec3 more;

vec3 turned(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }

void fold(out vec3 spot, out vec3 normal, out vec3 local) {
  vec3 s = box.xyz;
  if (part > 2.5) s = vec3(min(box.x, box.z), box.y, box.z);
  vec3 p = share * s + extra;
  vec3 n = facing;
  local = p;
  if (part > 0.5) {
    bool side = part > 2.5;
    // The long flaps lie on top, so they open first and close last.
    float a = side ? smoothstep(0.38, 1.0, box.w) * 2.15 : smoothstep(0.0, 0.72, box.w) * 2.05;
    float way = part == 1.0 || part == 3.0 ? 1.0 : -1.0;
    float c = cos(a), t = sin(a) * way;
    if (side) {
      p = vec3(p.x * c + p.y * t, p.y * c - p.x * t, p.z) + vec3(way * box.x, 2.0 * box.y - ${THICK}, 0.0);
      n = vec3(n.x * c + n.y * t, n.y * c - n.x * t, n.z);
    } else {
      p = vec3(p.x, p.y * c - p.z * t, p.z * c + p.y * t) + vec3(0.0, 2.0 * box.y, way * box.z);
      n = vec3(n.x, n.y * c - n.z * t, n.z * c + n.y * t);
    }
  }
  spot = turned(p * more.x, place.w) + place.xyz;
  normal = turned(n, place.w);
}`;

const VERTEX = `${HEAD}
${FOLD}
uniform mat4 lens;
out vec3 spot;
out vec3 normal;
out vec3 local;
flat out vec3 flatFacing;
flat out float which;
flat out vec4 size;
flat out vec4 tape;
flat out vec2 sheet;
void main() {
  fold(spot, normal, local);
  flatFacing = facing;
  which = part;
  size = box;
  tape = look;
  sheet = more.yz;
  gl_Position = lens * vec4(spot, 1.0);
}`;

const SHADE = `
uniform mat4 sun;
uniform highp sampler2DShadow shade;
uniform vec3 key;
float sunlight(vec3 at, vec3 n, float wide, int taps) {
  vec3 p = (sun * vec4(at + n * 0.02, 1.0)).xyz * 0.5 + 0.5;
  if (any(lessThan(p.xy, vec2(0.0))) || any(greaterThan(p.xy, vec2(1.0)))) return 1.0;
  float angle = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
  float sum = 0.0;
  for (int i = 0; i < taps; i++) {
    float r = sqrt((float(i) + 0.5) / float(taps)) * wide;
    float a = float(i) * 2.39996 + angle;
    sum += texture(shade, vec3(p.xy + r * vec2(cos(a), sin(a)), p.z - 0.0012 - r * 0.1));
  }
  return sum / float(taps);
}`;

const FRAGMENT = `${HEAD}
${SHADE}
in vec3 spot;
in vec3 normal;
in vec3 local;
flat in vec3 flatFacing;
flat in float which;
flat in vec4 size;
flat in vec4 tape;
flat in vec2 sheet;
uniform vec3 eye;
uniform sampler2D grain;
uniform sampler2D labels;
uniform float night;
out vec4 color;

vec3 film(vec3 c) { c = max(c, 0.0); c = c / (1.0 + max(c - 0.72, 0.0) * 0.55); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }

void main() {
  vec3 n = normalize(normal);
  vec3 f = flatFacing;
  vec3 a = abs(f);
  vec2 on = a.x > 0.7 ? local.zy : a.y > 0.7 ? local.xz : local.xy;
  float seed = fract(sheet.x * 0.371) * 7.0;
  vec4 g = texture(grain, on * 0.42 + seed);
  vec4 fine = texture(grain, on * 1.7 + seed * 1.3);
  vec3 base = vec3(0.60, 0.372, 0.178) * (0.90 + 0.13 * g.r + 0.075 * fine.g);
  float gloss = 0.03;
  float shut = 1.0;

  if (which < 0.5) {
    bool outside = dot(f, vec3(local.x / size.x, 0.0, local.z / size.z)) > 0.5;
    if (!outside && a.y < 0.7) {
      // Inside of a wall: the deeper, the less light arrives.
      base *= 1.05;
      shut = mix(0.42, 0.95, smoothstep(0.1, 1.0, local.y / (2.0 * size.y)));
    } else if (a.y > 0.7 && local.y < 0.2) shut = 0.5;
    else {
      shut = mix(0.66, 1.0, smoothstep(0.0, 0.34, local.y));
      // Below the edge where the flaps are folded.
      shut *= 1.0 - 0.16 * smoothstep(0.022, 0.0, abs(local.y - 2.0 * size.y + 0.012));
    }
    // The tape runs down over both short sides.
    if (outside && a.x > 0.7 && abs(local.z) < 0.092 && local.y > 2.0 * size.y - min(0.3, size.y)) {
      base = tape.rgb; gloss = 0.35;
    }
    if (outside && f.z > 0.7) {
      float wide = min(1.24 * size.x, 1.5 * size.y / ${LABEL_SHAPE});
      // On a high parcel it sits in the middle, where the eye is.
      vec2 from = vec2(size.x - 0.1 - wide, max(0.12 * min(1.0, size.y * 2.0), size.y - wide * 0.45));
      vec2 q = (local.xy - from) / vec2(wide, wide * ${LABEL_SHAPE});
      vec2 inside = step(vec2(0.0), q) * step(q, vec2(1.0));
      if (inside.x * inside.y > 0.0) {
        vec2 cell = vec2(mod(sheet.x, ${LABEL_COLUMNS}.0), floor(sheet.x / ${LABEL_COLUMNS}.0));
        vec2 grid = vec2(${LABEL_COLUMNS}.0, ${LABEL_ROWS}.0);
        vec2 uv = (cell + vec2(q.x, 1.0 - q.y)) / grid;
        base = textureGrad(labels, uv, dFdx(q) * vec2(1.0, -1.0) / grid, dFdy(q) * vec2(1.0, -1.0) / grid).rgb * 0.93;
        gloss = 0.08;
      } else {
        vec2 away = max(max(-q, q - 1.0), 0.0) * wide;
        shut *= 1.0 - 0.16 * exp(-length(away) * 90.0);
      }
    }
  } else {
    float reach = which > 2.5 ? min(size.x, size.z) : size.z;
    float edge = reach - abs(which > 2.5 ? local.x : local.z);
    bool rim = local.y > 0.004 && local.y < ${THICK} - 0.004 && a.y < 0.5;
    if (rim) {
      // The cut edge shows the wave between the two layers.
      float along = which > 2.5 ? local.z : local.x;
      base *= 0.72 + 0.32 * smoothstep(-0.3, 0.6, sin(along * 210.0) - abs(local.y / ${THICK} - 0.5) * 2.0);
    }
    if (which < 2.5 && f.y > 0.7) {
      if (edge < 0.1) { base = tape.rgb * (edge < 0.007 && size.w < 0.02 ? 0.93 : 1.0); gloss = 0.35; }
      else shut *= 1.0 - 0.07 * exp(-(edge - 0.1) * 60.0);
    }
    if (f.y < -0.7) base *= 1.06;
  }
  float grey = dot(base, vec3(0.3, 0.55, 0.15));
  base = mix(base, mix(vec3(grey), vec3(0.62, 0.64, 0.68), 0.55), tape.a * 0.86);

  vec3 look = normalize(eye - spot);
  if (dot(n, look) < 0.0) n = -n;
  float facingSun = max(dot(n, key), 0.0);
  float direct = facingSun * sunlight(spot, n, 0.0042, 14);
  // The white floor throws light back at everything that stands on it.
  vec3 soft = mix(vec3(0.50, 0.485, 0.47), vec3(0.62, 0.645, 0.69), n.y * 0.5 + 0.5);
  soft += vec3(0.10, 0.10, 0.105) * max(n.z, 0.0);
  vec3 light = soft * shut + direct * vec3(1.02, 0.955, 0.86) * mix(1.0, shut, 0.35);
  vec3 half_ = normalize(key + look);
  float shine = pow(max(dot(n, half_), 0.0), 40.0) * gloss * direct;
  float rim = pow(1.0 - max(dot(n, look), 0.0), 4.0) * 0.05;
  vec3 lit = base * light + shine + rim * shut * vec3(0.9, 0.95, 1.0) * 0.6;
  color = vec4(film(lit * mix(1.0, 0.74, night)), 1.0);
}`;

const PAPER_VERTEX = `${HEAD}
layout(location=0) in vec3 at;
uniform mat4 lens;
uniform vec4 place;
uniform vec4 box;
uniform float grow;
out vec3 spot;
out vec2 on;
vec3 turned(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }
void main() {
  vec3 p = vec3(at.x * (box.x - 0.03), box.y * 1.5 + at.y * min(box.y, 0.5), at.z * (box.z - 0.03));
  spot = turned(p * grow, place.w) + place.xyz;
  on = at.xz;
  gl_Position = lens * vec4(spot, 1.0);
}`;
const PAPER_FRAGMENT = `${HEAD}
${SHADE}
in vec3 spot;
in vec2 on;
uniform vec3 eye;
uniform float night;
out vec4 color;
void main() {
  vec3 n = normalize(cross(dFdx(spot), dFdy(spot)));
  if (n.y < 0.0) n = -n;
  float direct = max(dot(n, key), 0.0) * sunlight(spot, n, 0.004, 12);
  vec2 e = 1.0 - abs(on);
  float shut = mix(0.5, 1.0, smoothstep(0.0, 0.35, min(e.x, e.y)));
  vec3 c = vec3(0.9, 0.9, 0.91) * (vec3(0.50, 0.51, 0.54) * shut + direct * vec3(0.62, 0.59, 0.55));
  color = vec4(pow(clamp(c * mix(1.0, 0.8, night), 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;

const FLOOR_VERTEX = `${HEAD}
layout(location=0) in vec2 corner;
layout(location=1) in vec4 rect;
layout(location=2) in vec4 paint;
layout(location=3) in vec2 kind;
uniform mat4 lens;
uniform float height;
out vec3 spot;
out vec2 on;
flat out vec2 half_;
flat out vec4 fill;
flat out float shape;
void main() {
  vec2 grown = rect.zw + (kind.x > 9.5 ? 0.7 : 0.0);
  on = corner * grown;
  half_ = rect.zw;
  fill = paint;
  shape = kind.x;
  float c = cos(kind.y), s = sin(kind.y);
  vec2 p = kind.x > 9.5 ? vec2(c * on.x + s * on.y, c * on.y - s * on.x) : on;
  spot = vec3(rect.x + p.x, height, rect.y + p.y);
  gl_Position = lens * vec4(spot, 1.0);
}`;
const FLOOR_FRAGMENT = `${HEAD}
${SHADE}
in vec3 spot;
in vec2 on;
flat in vec2 half_;
flat in vec4 fill;
flat in float shape;
uniform vec4 reach;
uniform float night;
out vec4 color;
void main() {
  float a;
  float far = 1.0 - smoothstep(0.62, 1.0, length((spot.xz - reach.xy) / reach.zw));
  if (shape > 10.5) {
    // The floor is the page itself. Only what falls on it is drawn.
    a = (1.0 - sunlight(spot, vec3(0.0, 1.0, 0.0), 0.0065, 28)) * mix(0.25, 0.5, night) * far;
    color = vec4(mix(vec3(0.055, 0.085, 0.16), vec3(0.0), night) * a, a);
    return;
  }
  if (shape > 9.5) {
    // Under and around a parcel hardly any light arrives.
    vec2 q = max(abs(on) - half_ + 0.03, 0.0);
    float l = length(q);
    a = (0.34 * exp(-l * 15.0) + 0.13 * exp(-l * 4.2)) * fill.a * smoothstep(0.7, 0.4, l) * far;
    color = vec4(mix(vec3(0.055, 0.085, 0.16), vec3(0.0), night) * a, a);
    return;
  }
  float d;
  if (shape < 0.5 || shape > 2.5) {
    float corner = shape > 4.5 ? 0.22 : shape > 3.5 ? 0.0 : half_.y;
    vec2 q = abs(on) - half_ + corner;
    d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
  } else {
    d = length(on) - half_.x;
    if (shape < 1.5) d = max(d, half_.x * 0.5 - length(on));
  }
  float soft = fwidth(d) + 1e-5;
  a = (1.0 - smoothstep(-soft * 0.5, soft * 0.5, d)) * fill.a * far;
  if (shape > 2.5 && shape < 3.5) a *= smoothstep(-0.1, 0.1, sin(on.x * 17.0));
  color = vec4(fill.rgb * a, a);
}`;

const DEPTH_VERTEX = `${HEAD}
${FOLD}
uniform mat4 sun;
void main() { vec3 a, b, c; fold(a, b, c); gl_Position = sun * vec4(a, 1.0); }`;
const DEPTH_FRAGMENT = `${HEAD}
void main() {}`;

/**
 * One board with rounded edges. Every corner is a share of the parcel's half size plus a fixed part, so the same
 * board fits every parcel and its thickness never stretches.
 */
function board(points: number[], corners: number[], part: number, from: [Vec, Vec], to: [Vec, Vec]) {
  const round = 0.009;
  const axes = [0, 1, 2] as const;
  for (const axis of axes)
    for (const side of [-1, 1]) {
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3] as [0 | 1 | 2, 0 | 1 | 2];
      const first = points.length / 10;
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 4; i++) {
          const n: Vec = [0, 0, 0];
          n[axis] = side;
          if (i === 0 || i === 3) n[u] = i ? 1 : -1;
          if (j === 0 || j === 3) n[v] = j ? 1 : -1;
          const size = Math.hypot(...n);
          const end: Record<number, boolean> = { [axis]: side > 0, [u]: i > 1, [v]: j > 1 };
          const share = axes.map((k) => (end[k] ? to[0][k] : from[0][k]));
          const extra = axes.map((k) => (end[k] ? to[1][k] - round : from[1][k] + round) + (round * n[k]) / size);
          points.push(...share, ...extra, ...n.map((value) => value / size), part);
        }
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 3; i++) {
          const k = first + j * 4 + i;
          if (side > 0) corners.push(k, k + 1, k + 4, k + 4, k + 1, k + 5);
          else corners.push(k, k + 4, k + 1, k + 4, k + 5, k + 1);
        }
    }
}

function cardboard() {
  const points: number[] = [];
  const corners: number[] = [];
  const t = THICK;
  const gap = 0.002;
  // Floor and four walls. The height runs from 0 to 2, because the parcel stands on its lower side.
  board(points, corners, 0, [[-1, 0, -1], [0, 0, 0]], [[1, 0, 1], [0, t, 0]]); // prettier-ignore
  board(points, corners, 0, [[-1, 0, 1], [0, 0, -t]], [[1, 2, 1], [0, -t * 0.4, 0]]); // prettier-ignore
  board(points, corners, 0, [[-1, 0, -1], [0, 0, 0]], [[1, 2, -1], [0, -t * 0.4, t]]); // prettier-ignore
  board(points, corners, 0, [[1, 0, -1], [-t, 0, 0]], [[1, 2, 1], [0, -t, 0]]); // prettier-ignore
  board(points, corners, 0, [[-1, 0, -1], [0, 0, 0]], [[-1, 2, 1], [t, -t, 0]]); // prettier-ignore
  // Front and back flap meet in the middle, the short ones lie below them.
  board(points, corners, 1, [[-1, 0, -1], [0, -t, gap]], [[1, 0, 0], [0, 0, 0]]); // prettier-ignore
  board(points, corners, 2, [[-1, 0, 0], [0, -t, 0]], [[1, 0, 1], [0, 0, -gap]]); // prettier-ignore
  board(points, corners, 3, [[-1, 0, -1], [gap, -t, t]], [[0, 0, 1], [0, 0, -t]]); // prettier-ignore
  board(points, corners, 4, [[0, 0, -1], [0, -t, t]], [[1, 0, 1], [-gap, 0, -t]]); // prettier-ignore
  return { points: new Float32Array(points), corners: new Uint16Array(corners) };
}

/** Crumpled tissue paper, as wide as the parcel. */
function tissue() {
  const steps = 44;
  let seed = 11;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const folds = Array.from({ length: 26 }, () => {
    const a = chance() * 6.283;
    return {
      x: Math.cos(a),
      z: Math.sin(a),
      at: chance() * 2 - 1,
      high: (chance() - 0.35) * 0.3,
      wide: 0.18 + chance() * 0.5,
    };
  });
  const points: number[] = [];
  const corners: number[] = [];
  for (let j = 0; j <= steps; j++)
    for (let i = 0; i <= steps; i++) {
      const [x, z] = [(i / steps) * 2 - 1, (j / steps) * 2 - 1];
      const y = folds.reduce((sum, f) => {
        const off = Math.abs(x * f.x + z * f.z - f.at) / f.wide;
        return sum + (off < 1 ? f.high * (1 - off) : 0);
      }, 0);
      points.push(x, y - 0.25 * Math.max(Math.abs(x), Math.abs(z)) ** 6, z);
      if (i < steps && j < steps) {
        const k = j * (steps + 1) + i;
        corners.push(k, k + 1, k + steps + 1, k + steps + 1, k + 1, k + steps + 2);
      }
    }
  return { points: new Float32Array(points), corners: new Uint16Array(corners) };
}

/** Clouds of pulp in red, short fibres in green. */
function pulp() {
  const size = 512;
  let seed = 5;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const layer = (cells: number) => {
    const grid = Array.from({ length: cells * cells }, chance);
    const at = (x: number, y: number) => grid[(y % cells) * cells + (x % cells)]!;
    return (px: number, py: number) => {
      const [x, y] = [(px / size) * cells, (py / size) * cells];
      const [ix, iy] = [Math.floor(x), Math.floor(y)];
      const [fx, fy] = [x - ix, y - iy].map((f) => f * f * (3 - 2 * f)) as [number, number];
      const top = at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx;
      const low = at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx;
      return top * (1 - fy) + low * fy;
    };
  };
  const [large, middle, small] = [layer(6), layer(18), layer(64)];
  const fibres = new Float32Array(size * size).fill(0.5);
  for (let i = 0; i < 5200; i++) {
    const [x, y, a, long] = [chance() * size, chance() * size, (chance() - 0.5) * 1.1, 6 + chance() * 22];
    const dark = chance() < 0.45 ? -0.24 : 0.16;
    for (let s = 0; s < long; s++) {
      const [px, py] = [Math.floor(x + Math.cos(a) * s) & 511, Math.floor(y + Math.sin(a) * s) & 511];
      fibres[py * size + px] += dark * Math.sin((Math.PI * s) / long);
    }
  }
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      data[i * 4] = 255 * (large(x, y) * 0.5 + middle(x, y) * 0.3 + small(x, y) * 0.2);
      data[i * 4 + 1] = 255 * Math.min(1, Math.max(0, fibres[i]! + (chance() - 0.5) * 0.14));
      data[i * 4 + 3] = 255;
    }
  return { size, data };
}

const unit = (v: Vec): Vec => v.map((value) => value / Math.hypot(...v)) as Vec;
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Low enough for long shadows to the right, high enough to light the tops. */
const KEY = unit([-0.62, 1, 0.42]);

/** Looks along the light, without perspective. Column by column. */
function sunView(x: number, z: number, wide: number) {
  const side = unit(cross([0, 1, 0], KEY));
  const up = cross(KEY, side);
  const middle: Vec = [x, 0, z];
  return [0, 1, 2]
    .flatMap((i) => [side[i]! / wide, up[i]! / wide, -KEY[i]! / 24, 0])
    .concat([-dot(side, middle) / wide, -dot(up, middle) / wide, dot(KEY, middle) / 24, 1]);
}

type Frame = { side: Vec; up: Vec; back: Vec; eye: Vec };
function stand(camera: Camera): Frame {
  const [cy, sy, cp, sp] = [Math.cos(camera.yaw), Math.sin(camera.yaw), Math.cos(camera.pitch), Math.sin(camera.pitch)];
  const back: Vec = [sy * cp, sp, cy * cp];
  const side: Vec = [cy, 0, -sy];
  const eye = [camera.x, camera.y, camera.z].map((v, i) => v + back[i]! * camera.distance) as Vec;
  return { side, up: cross(back, side), back, eye };
}

/** Where a point of the scene appears, in pixels of a canvas of this size. `scale` is the pixels per unit there. */
export function project(camera: Camera, point: Vec, width: number, height: number) {
  const { side, up, back, eye } = stand(camera);
  const from = point.map((v, i) => v - eye[i]!) as Vec;
  const depth = -dot(from, back);
  const scale = height / 2 / LENS / depth;
  return {
    x: width / 2 + dot(from, side) * scale + (camera.left * width) / 2,
    y: height / 2 - dot(from, up) * scale - (camera.up * height) / 2,
    scale,
  };
}

/** The ray from the eye through a pixel. */
export function rayAt(camera: Camera, px: number, py: number, width: number, height: number) {
  const { side, up, back, eye } = stand(camera);
  const [a, b] = [
    ((px - width / 2 - (camera.left * width) / 2) / (height / 2)) * LENS,
    (-(py - height / 2 + (camera.up * height) / 2) / (height / 2)) * LENS,
  ];
  return { eye, way: unit(side.map((v, i) => v * a + up[i]! * b - back[i]!) as Vec) };
}

function lensOf(camera: Camera, width: number, height: number) {
  const { side, up, back, eye } = stand(camera);
  const tall = 1 / LENS;
  const wide = (tall * height) / width;
  const [p, q] = [-(FAR + NEAR) / (FAR - NEAR), (-2 * FAR * NEAR) / (FAR - NEAR)];
  // The shift moves the picture, not the eye, so it is added in proportion to the depth.
  const columns = [0, 1, 2].flatMap((i) => [
    side[i]! * wide - back[i]! * camera.left,
    up[i]! * tall - back[i]! * camera.up,
    back[i]! * p,
    -back[i]!,
  ]);
  const [sx, sy, sz] = [dot(side, eye), dot(up, eye), dot(back, eye)];
  return columns.concat([-sx * wide + sz * camera.left, -sy * tall + sz * camera.up, -sz * p + q, sz]);
}

const MOST = 256;
const MOST_MARKS = 128;

/** Null where the browser cannot draw it. `labels` is the sheet with all labels, see LABEL_COLUMNS and LABEL_ROWS. */
export function createPainter(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    powerPreference: "high-performance",
  });
  if (!gl) return null;

  function link(vertex: string, fragment: string) {
    const program = gl!.createProgram();
    for (const [type, source] of [
      [gl!.VERTEX_SHADER, vertex],
      [gl!.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl!.createShader(type)!;
      gl!.shaderSource(shader, source);
      gl!.compileShader(shader);
      gl!.attachShader(program, shader);
    }
    gl!.linkProgram(program);
    if (!gl!.getProgramParameter(program, gl!.LINK_STATUS)) return null;
    const known = new Map<string, WebGLUniformLocation | null>();
    const at = (name: string) => {
      if (!known.has(name)) known.set(name, gl!.getUniformLocation(program, name));
      return known.get(name)!;
    };
    return { program, at };
  }
  const box = link(VERTEX, FRAGMENT);
  const depth = link(DEPTH_VERTEX, DEPTH_FRAGMENT);
  const paper = link(PAPER_VERTEX, PAPER_FRAGMENT);
  const floor = link(FLOOR_VERTEX, FLOOR_FRAGMENT);
  if (!box || !depth || !paper || !floor) return null;

  const buffer = (target: number, data: AllowSharedBufferSource | number, use: number = gl.STATIC_DRAW) => {
    const made = gl.createBuffer();
    gl.bindBuffer(target, made);
    if (typeof data === "number") gl.bufferData(target, data, use);
    else gl.bufferData(target, data, use);
    return made;
  };
  const attributes = (sizes: number[], first: number, stride: number, each: 0 | 1) => {
    let offset = 0;
    sizes.forEach((size, i) => {
      gl.enableVertexAttribArray(first + i);
      gl.vertexAttribPointer(first + i, size, gl.FLOAT, false, stride * 4, offset * 4);
      gl.vertexAttribDivisor(first + i, each);
      offset += size;
    });
  };

  const board = cardboard();
  const boxes = gl.createVertexArray();
  gl.bindVertexArray(boxes);
  buffer(gl.ARRAY_BUFFER, board.points);
  attributes([3, 3, 3, 1], 0, 10, 0);
  const instances = buffer(gl.ARRAY_BUFFER, MOST * 15 * 4, gl.DYNAMIC_DRAW);
  attributes([4, 4, 4, 3], 4, 15, 1);
  buffer(gl.ELEMENT_ARRAY_BUFFER, board.corners);

  const sheet = tissue();
  const papers = gl.createVertexArray();
  gl.bindVertexArray(papers);
  buffer(gl.ARRAY_BUFFER, sheet.points);
  attributes([3], 0, 3, 0);
  buffer(gl.ELEMENT_ARRAY_BUFFER, sheet.corners);

  const marks = gl.createVertexArray();
  gl.bindVertexArray(marks);
  buffer(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  attributes([2], 0, 2, 0);
  const rects = buffer(gl.ARRAY_BUFFER, (MOST + MOST_MARKS + 1) * 10 * 4, gl.DYNAMIC_DRAW);
  attributes([4, 4, 2], 1, 10, 1);
  gl.bindVertexArray(null);

  const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
  function texture(fill: () => void, wrap: number) {
    const made = gl!.createTexture();
    gl!.bindTexture(gl!.TEXTURE_2D, made);
    fill();
    gl!.generateMipmap(gl!.TEXTURE_2D);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR_MIPMAP_LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, wrap);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, wrap);
    if (sharp) gl!.texParameterf(gl!.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return made;
  }
  gl.activeTexture(gl.TEXTURE0);
  const { size, data } = pulp();
  const grain = texture(
    () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data),
    gl.REPEAT,
  );
  let labels: WebGLTexture | null = null;

  const shade = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shade);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shade, 0);
  gl.drawBuffers([gl.NONE]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  return {
    print(sheetOfLabels: HTMLCanvasElement) {
      gl.activeTexture(gl.TEXTURE0);
      if (labels) gl.deleteTexture(labels);
      labels = texture(
        () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, sheetOfLabels),
        gl.CLAMP_TO_EDGE,
      );
    },
    /** `reach` is the part of the floor that can be seen: its middle and half its size. */
    draw(
      camera: Camera,
      parcels: ParcelPose[],
      flat: Mark[],
      reach: { x: number; z: number; w: number; d: number },
      light: Light,
    ) {
      const shown = parcels.filter((p) => p.size > 0.01).slice(0, MOST);
      const { width, height } = canvas;
      const { eye } = stand(camera);
      const lens = lensOf(camera, width, height);
      const sun = sunView(reach.x, reach.z, Math.max(reach.w, reach.d) + 1.2);
      const night = light.dark ? 1 : 0;

      const each = new Float32Array(shown.length * 15);
      shown.forEach((p, i) =>
        each.set([p.x, p.y, p.z, p.turn, p.w, p.h, p.d, p.open, ...p.tape, p.dull, p.size, p.label, 0], i * 15),
      );
      gl.bindBuffer(gl.ARRAY_BUFFER, instances);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, each);
      const lines = flat.slice(0, MOST_MARKS);
      const ground = new Float32Array((lines.length + shown.length + 1) * 10);
      lines.forEach((m, i) => ground.set([m.x, m.z, m.w, m.d, ...m.color, m.alpha, MARKS.indexOf(m.kind), 0], i * 10));
      shown.forEach((p, i) =>
        ground.set(
          [p.x, p.z, p.w * p.size, p.d * p.size, 0, 0, 0, Math.exp(-p.y * 2.4) * p.size, 10, p.turn],
          (lines.length + i) * 10,
        ),
      );
      ground.set(
        [reach.x, reach.z, reach.w * 1.3, reach.d * 1.3, 0, 0, 0, 1, 11, 0],
        (lines.length + shown.length) * 10,
      );
      gl.bindBuffer(gl.ARRAY_BUFFER, rects);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, ground);

      const count = board.corners.length;
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.viewport(0, 0, SHADOW, SHADOW);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(depth.program);
      gl.uniformMatrix4fv(depth.at("sun"), false, sun);
      gl.bindVertexArray(boxes);
      if (shown.length) gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0, shown.length);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, grain);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, labels);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, shade);

      const common = ({ program, at }: NonNullable<ReturnType<typeof link>>) => {
        gl.useProgram(program);
        gl.uniformMatrix4fv(at("lens"), false, lens);
        gl.uniformMatrix4fv(at("sun"), false, sun);
        gl.uniform3fv(at("key"), KEY);
        gl.uniform3fv(at("eye"), eye);
        gl.uniform1i(at("shade"), 2);
        gl.uniform1f(at("night"), night);
      };

      common(floor);
      gl.uniform1f(floor.at("height"), 0);
      gl.uniform4f(floor.at("reach"), reach.x, reach.z, reach.w, reach.d);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.bindVertexArray(marks);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lines.length + shown.length + 1);

      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      if (!shown.length || !labels) return;
      common(box);
      gl.uniform1i(box.at("grain"), 0);
      gl.uniform1i(box.at("labels"), 1);
      gl.bindVertexArray(boxes);
      gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0, shown.length);

      const wide = shown.filter((p) => p.open > 0.02);
      if (!wide.length) return;
      common(paper);
      gl.bindVertexArray(papers);
      for (const p of wide) {
        gl.uniform4f(paper.at("place"), p.x, p.y, p.z, p.turn);
        gl.uniform4f(paper.at("box"), p.w, p.h, p.d, p.open);
        gl.uniform1f(paper.at("grow"), p.size);
        gl.drawElements(gl.TRIANGLES, sheet.corners.length, gl.UNSIGNED_SHORT, 0);
      }
    },
    stop() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
