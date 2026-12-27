/**
 * Draws a hardcover book that opens and whose pages turn. Everything is calculated here: the shape of the bent pages
 * and the light with real shadows. The text on the pages comes from 2D canvases, so it is always in the right language.
 */

export type Page = HTMLCanvasElement;

export type Pose = {
  /** -1: closed, 0: first double page, 1: second, and so on. Between them pages are turning. */
  place: number;
  /** How far the corner under the pointer is lifted, 0 to 1. */
  lift: number;
  /** Turned on the table and tilted away from the viewer, in radians. */
  spin: number;
  tilt: number;
  /** Width of the open book as a share of the canvas width. */
  size: number;
  /** Where the middle is, as a share of the canvas from its centre. */
  x: number;
  y: number;
};

/** A page is 1 wide. */
export const PAGE_HEIGHT = 1.36;
const THICK = 0.17;
const BOARD = 0.032;
const OVER = 0.035;
/** Pages that turn together from one double page to the next. */
const LEAVES = 3;
const STEPS = 36;
const ROWS = 14;
const DISTANCE = 7.5;
const SHADOW = 2048;

const HEAD = `#version 300 es
precision highp float;`;
const VERTEX = `${HEAD}
in vec3 at;
in vec3 to;
in vec2 on;
uniform mat3 turn;
uniform vec3 middle;
uniform vec4 view;
out vec3 spot;
out vec3 seen;
out vec3 normal;
out vec2 uv;
void main() {
  spot = at;
  seen = turn * (at - middle);
  normal = to;
  uv = on;
  float depth = ${DISTANCE.toFixed(1)} - seen.z;
  gl_Position = vec4(seen.x * view.x + view.z * depth, seen.y * view.y + view.w * depth, 2.6667 * depth - 18.3333, depth);
}`;

const FRAGMENT = `${HEAD}
precision highp sampler2DShadow;
in vec3 spot;
in vec3 seen;
in vec3 normal;
in vec2 uv;
uniform mat3 turn;
uniform mat4 sun;
uniform int kind;
uniform float open;
uniform float covered;
uniform sampler2D front;
uniform sampler2D back;
uniform sampler2D grain;
uniform sampler2DShadow shade;
uniform vec3 key;
out vec4 color;

/** Share of the window's light that arrives, 0 to 1. The shadow gets softer with a wide, turned pattern. */
float sunlight(vec3 n, float wide) {
  vec3 p = (sun * vec4(spot + n * 0.006, 1.0)).xyz * 0.5 + 0.5;
  float angle = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
  float sum = 0.0;
  for (int i = 0; i < 20; i++) {
    float r = sqrt((float(i) + 0.5) / 20.0) * wide;
    float a = float(i) * 2.39996 + angle;
    sum += texture(shade, vec3(p.xy + r * vec2(cos(a), sin(a)), p.z - 0.0016 - r * 0.12));
  }
  return sum / 20.0;
}
vec3 film(vec3 c) { return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }

void main() {
  vec3 n = normalize(normal);
  if (kind == 4) {
    // The table is the page itself, only the shadow is drawn.
    float dark = (1.0 - sunlight(n, 0.022)) * 0.3;
    vec2 q = max(abs(spot.xy - vec2(covered, 0.0)) - vec2(uv.x, ${(PAGE_HEIGHT / 2 + OVER).toFixed(3)}), 0.0);
    dark = max(dark, 0.0) + 0.34 * exp(-length(q) * 22.0) + 0.1 * exp(-length(q) * 5.0);
    float far = smoothstep(2.6, 1.3, length(spot.xy));
    color = vec4(vec3(0.05, 0.08, 0.15) * min(dark, 0.62) * far, min(dark, 0.62) * far);
    return;
  }
  vec3 eye = normalize(vec3(0.0, 0.0, ${DISTANCE.toFixed(1)}) - seen);
  vec3 base;
  float rough = 0.0;
  float shut = 1.0;
  if (kind == 0) {
    bool face = gl_FrontFacing;
    base = face ? texture(front, uv).rgb : texture(back, vec2(1.0 - uv.x, uv.y)).rgb;
    base *= 0.985 + 0.03 * texture(grain, uv * vec2(5.0, 6.8)).b;
    shut = 1.0 - (0.42 * exp(-uv.x * 15.0) + 0.14 * exp(-uv.x * 4.0)) * open;
  } else if (kind == 1) {
    // The cut edge of the pages.
    float line = texture(grain, vec2(uv.x * 0.7, uv.y * 0.5)).g;
    base = vec3(0.90, 0.885, 0.85) * (0.84 + 0.16 * line);
    shut = 0.72 + 0.28 * smoothstep(0.0, 0.05, spot.z);
  } else {
    // Woven cloth. The title is pressed in with white foil.
    vec2 place = spot.xy * 3.4 + spot.z * vec2(3.4, 0.0);
    vec4 cloth = texture(grain, place);
    vec4 beside = texture(grain, place + vec2(0.002, 0.0));
    vec4 above = texture(grain, place + vec2(0.0, 0.002));
    float foil = kind == 3 ? texture(front, uv).r : 0.0;
    base = mix(vec3(0.004, 0.092, 0.056) * (0.45 + 0.95 * cloth.r), vec3(0.86, 0.87, 0.85), foil);
    vec3 bump = vec3(cloth.r - beside.r, cloth.r - above.r, 0.0) * 0.5 * (1.0 - foil);
    n = normalize(n + bump);
    rough = mix(0.02, 0.4, foil);
  }
  vec3 world = turn * n;
  if (dot(world, eye) < 0.0) { n = -n; world = -world; }
  float facing = max(dot(n, key), 0.0);
  float direct = facing * sunlight(n, kind == 0 ? 0.014 : 0.009);
  vec3 soft = mix(vec3(0.40, 0.405, 0.42), vec3(0.60, 0.61, 0.63), n.z * 0.5 + 0.5);
  vec3 light = soft * shut + direct * vec3(0.60, 0.565, 0.515) * mix(1.0, shut, 0.7);
  vec3 half_ = normalize(turn * key + eye);
  float gloss = pow(max(dot(world, half_), 0.0), 26.0) * rough * direct;
  float rim = pow(1.0 - max(dot(world, eye), 0.0), 4.0) * 0.008 * step(1.5, float(kind));
  color = vec4(film(base * light * 1.0 + gloss * 0.35 + rim), 1.0);
}`;

const DEPTH_VERTEX = `${HEAD}
in vec3 at;
uniform mat4 sun;
void main() { gl_Position = sun * vec4(at, 1.0); }`;
const DEPTH_FRAGMENT = `${HEAD}
void main() {}`;

type Vec = [number, number, number];
type Shape = { points: number[]; corners: number[] };
const mix = (a: number, b: number, part: number) => a + (b - a) * part;
const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const smooth = (value: number) => {
  const part = clamp(value);
  return part * part * (3 - 2 * part);
};

/** The upper line of a page seen from below: rises from the fold and runs flat to the edge. One angle per step. */
const restAngles = (rise: number) =>
  Array.from({ length: STEPS }, (_, i) => {
    const s = (i + 0.5) / STEPS;
    const near = Math.max(0, 1 - s / 0.34);
    return Math.atan((rise * 3 * near * near) / 0.34 - 0.03 * s);
  });

function line(angles: number[], z: number) {
  const points: [number, number][] = [[0, z]];
  for (const angle of angles) {
    const [x, y] = points.at(-1)!;
    points.push([x + Math.cos(angle) / STEPS, y + Math.sin(angle) / STEPS]);
  }
  return points;
}

/** A sheet from one line per row. */
function sheet(rows: [number, number][][]): Shape {
  const points: number[] = [];
  const corners: number[] = [];
  const last = rows.length - 1;
  rows.forEach((row, r) => {
    const y = (r / last - 0.5) * PAGE_HEIGHT;
    row.forEach(([x, z], i) => {
      const a = row[Math.max(i - 1, 0)]!;
      const b = row[Math.min(i + 1, row.length - 1)]!;
      const below = rows[Math.max(r - 1, 0)]![i]!;
      const above = rows[Math.min(r + 1, last)]![i]!;
      const way = ((Math.min(r + 1, last) - Math.max(r - 1, 0)) / last) * PAGE_HEIGHT;
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const [ux, uz] = [(above[0] - below[0]) / way, (above[1] - below[1]) / way];
      // (dx, 0, dz) x (ux, 1, uz)
      const n: Vec = [-dz, dz * ux - dx * uz, dx];
      const size = Math.hypot(...n) || 1;
      points.push(x, y, z, n[0] / size, n[1] / size, n[2] / size, i / STEPS, 1 - r / last);
      if (r === last || i === row.length - 1) return;
      const k = r * row.length + i;
      corners.push(k, k + 1, k + row.length, k + row.length, k + 1, k + row.length + 1);
    });
  });
  return { points, corners };
}

function face(shape: Shape, corners: [Vec, Vec, Vec, Vec], uv: [number, number][]) {
  const [a, b, , d] = corners;
  const u = b.map((v, i) => v - a[i]!) as Vec;
  const w = d.map((v, i) => v - a[i]!) as Vec;
  const n: Vec = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  const size = Math.hypot(...n) || 1;
  const first = shape.points.length / 8;
  corners.forEach((p, i) => shape.points.push(...p, n[0] / size, n[1] / size, n[2] / size, ...uv[i]!));
  shape.corners.push(first, first + 1, first + 2, first, first + 2, first + 3);
}

/** The three cut sides of a stack of pages below its upper line. `side` is 1 for the right stack, -1 for the left. */
function cut(upper: [number, number][], side: number): Shape {
  const shape: Shape = { points: [], corners: [] };
  const y = PAGE_HEIGHT / 2;
  const turned = (list: Vec[]) => (side > 0 ? list : [...list].reverse()) as [Vec, Vec, Vec, Vec];
  const marks = (list: [number, number][]) => (side > 0 ? list : [...list].reverse());
  upper.slice(1).forEach(([x1, z1], i) => {
    const [x0, z0] = upper[i]!;
    const [a, b] = [side * x0, side * x1];
    const along: [number, number][] = [
      [x0, 0],
      [x1, 0],
      [x1, z1 * 8],
      [x0, z0 * 8],
    ];
    face(
      shape,
      turned([
        [a, -y, 0],
        [b, -y, 0],
        [b, -y, z1],
        [a, -y, z0],
      ]),
      marks(along),
    );
    face(
      shape,
      turned([
        [b, y, 0],
        [a, y, 0],
        [a, y, z0],
        [b, y, z1],
      ]),
      marks([along[1]!, along[0]!, along[3]!, along[2]!]),
    );
  });
  const [x, z] = upper.at(-1)!;
  const edge = side * x;
  face(
    shape,
    turned([
      [edge, -y, 0],
      [edge, y, 0],
      [edge, y, z],
      [edge, -y, z],
    ]),
    marks([
      [0, 0],
      [1.4, 0],
      [1.4, z * 8],
      [0, z * 8],
    ]),
  );
  return shape;
}

/**
 * A stiff board that starts at one point and lies in one direction, seen from the lower end of the book.
 * `side` says to which side of that line its thickness goes: 1 is below a line to the right. `outside` gets the title.
 */
function board(from: [number, number], angle: number, length: number, side: 1 | -1): { all: Shape; outside: Shape } {
  const y = PAGE_HEIGHT / 2 + OVER;
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const at = (along: number, out: number, up: number): Vec => [
    from[0] + c * along + s * out * side,
    up,
    from[1] + s * along - c * out * side,
  ];
  const all: Shape = { points: [], corners: [] };
  const outside: Shape = { points: [], corners: [] };
  const flat: [number, number][] = Array.from({ length: 4 }, () => [0, 0]);
  face(all, [at(0, 0, -y), at(length, 0, -y), at(length, 0, y), at(0, 0, y)], flat);
  for (const along of [0, length])
    face(all, [at(along, 0, -y), at(along, BOARD, -y), at(along, BOARD, y), at(along, 0, y)], flat);
  for (const up of [-y, y]) face(all, [at(0, 0, up), at(length, 0, up), at(length, BOARD, up), at(0, BOARD, up)], flat);
  face(
    outside,
    [at(0, BOARD, -y), at(length, BOARD, -y), at(length, BOARD, y), at(0, BOARD, y)],
    [
      [0, 1],
      [1, 1],
      [1, 0],
      [0, 0],
    ],
  );
  return { all, outside };
}

/** Fine patterns in one picture: woven cloth in red, edges of pages in green, fibres of paper in blue. */
function patterns() {
  const size = 512;
  const data = new Uint8Array(size * size * 4);
  let seed = 7;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const threads = Array.from({ length: size }, () => 0.75 + chance() * 0.25);
  const pages = Array.from({ length: size }, () => chance());
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [across, along] = [x >> 2, y >> 2];
      const over = (across + along) % 2 === 0;
      const round = over ? Math.sin((((y % 4) + 0.5) / 4) * Math.PI) : Math.sin((((x % 4) + 0.5) / 4) * Math.PI);
      const i = (y * size + x) * 4;
      data[i] = 255 * clamp(round * (over ? threads[along * 4]! : threads[across * 4]!) * (0.8 + 0.2 * chance()));
      data[i + 1] = 255 * pages[y]!;
      data[i + 2] = 255 * chance();
      data[i + 3] = 255;
    }
  return { size, data };
}

const KEY: Vec = (() => {
  const v: Vec = [-0.52, 0.5, 0.95];
  const size = Math.hypot(...v);
  return v.map((x) => x / size) as Vec;
})();

/** Looks from the window onto the book, without perspective. Column by column. */
const SUN = (() => {
  const side: Vec = [KEY[2], 0, -KEY[0]].map((v) => v / Math.hypot(KEY[2], KEY[0])) as Vec;
  const up: Vec = [
    KEY[1] * side[2] - KEY[2] * side[1],
    KEY[2] * side[0] - KEY[0] * side[2],
    KEY[0] * side[1] - KEY[1] * side[0],
  ];
  const wide = 1 / 1.75;
  return [0, 1, 2].flatMap((i) => [side[i]! * wide, up[i]! * wide, -KEY[i]! * 0.4, 0]).concat([0, 0, 0, 1]);
})();

/** `spreads` holds the left and right page of each double page. Null where the browser cannot draw it. */
export function createBook(canvas: HTMLCanvasElement, cover: Page, spreads: [Page, Page][], blank: Page) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "high-performance" });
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
    ["at", "to", "on"].forEach((name, i) => gl!.bindAttribLocation(program, i, name));
    gl!.linkProgram(program);
    return gl!.getProgramParameter(program, gl!.LINK_STATUS) ? program : null;
  }
  const program = link(VERTEX, FRAGMENT);
  const depth = link(DEPTH_VERTEX, DEPTH_FRAGMENT);
  if (!program || !depth) return null;
  const at = (name: string) => gl.getUniformLocation(program, name);
  const places = {
    turn: at("turn"),
    middle: at("middle"),
    view: at("view"),
    kind: at("kind"),
    open: at("open"),
    covered: at("covered"),
  };

  const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
  function texture(fill: () => void, repeat = false) {
    const made = gl!.createTexture();
    gl!.activeTexture(gl!.TEXTURE0);
    gl!.bindTexture(gl!.TEXTURE_2D, made);
    fill();
    gl!.generateMipmap(gl!.TEXTURE_2D);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR_MIPMAP_LINEAR);
    for (const side of [gl!.TEXTURE_WRAP_S, gl!.TEXTURE_WRAP_T])
      gl!.texParameteri(gl!.TEXTURE_2D, side, repeat ? gl!.REPEAT : gl!.CLAMP_TO_EDGE);
    if (sharp) gl!.texParameterf(gl!.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return made;
  }
  // Colours are stored as seen and calculated as light, so the graphics card converts them.
  const printed = (page: Page) =>
    texture(() => gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, page));
  const title = printed(cover);
  const empty = printed(blank);
  const pages = spreads.map(([left, right]) => [printed(left), printed(right)] as const);
  const { size, data } = patterns();
  const grain = texture(
    () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data),
    true,
  );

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

  gl.useProgram(depth);
  gl.uniformMatrix4fv(gl.getUniformLocation(depth, "sun"), false, SUN);
  gl.useProgram(program);
  gl.uniformMatrix4fv(at("sun"), false, SUN);
  gl.uniform3fv(at("key"), KEY);
  ["front", "back", "grain", "shade"].forEach((name, i) => gl.uniform1i(at(name), i));

  gl.bindVertexArray(gl.createVertexArray());
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  [3, 3, 2].forEach((count, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, count, gl.FLOAT, false, 32, [0, 12, 24][i]!);
  });
  gl.enable(gl.DEPTH_TEST);
  gl.polygonOffset(1, 1);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  type Part = { shape: Shape; kind: number; front?: WebGLTexture; back?: WebGLTexture };

  function build(place: number, lift: number): { parts: Part[]; open: number } {
    const from = clamp(Math.floor(place), -1, spreads.length - 2);
    const part = clamp(place - from);
    const opening = from < 0 ? part : 1;
    const flat = smooth(opening / 0.8);
    const turnedPages = (index: number) => (index < 0 ? 0 : 0.014 + 0.036 * index);
    const left = mix(turnedPages(from), turnedPages(from + 1), smooth(part * 1.2 - 0.2));
    const right = THICK - 0.008 - left;
    const fold = mix(THICK - 0.008, 0.026, flat);
    const parts: Part[] = [];

    // Cover: right board, spine, left board. Closed, the spine stands upright.
    const hinge: [number, number] = [mix(-0.012, THICK / 2, flat), 0];
    const rise = mix(Math.PI / 2, Math.PI, flat);
    const other: [number, number] = [hinge[0] + Math.cos(rise) * THICK, Math.sin(rise) * THICK];
    const swing = mix(0, Math.PI, flat);
    const width = 1 + OVER;
    const under = board(hinge, 0, width - hinge[0], 1);
    const spine = board(other, rise + Math.PI, THICK, 1);
    const lid = board(other, swing, width - Math.abs(mix(0, other[0], flat)), -1);
    for (const { all, outside } of [under, spine]) parts.push({ shape: all, kind: 2 }, { shape: outside, kind: 2 });
    parts.push({ shape: lid.all, kind: 2 }, { shape: lid.outside, kind: 3, front: title });

    // The two stacks of pages.
    const onRight = restAngles(right - fold);
    const onLeft = restAngles(left - fold);
    const upperRight = line(onRight, fold);
    const upperLeft = line(onLeft, fold);
    const next = from + 1;

    // How far each page in the air has come, and how high the pointer lifts the corner of the first one.
    const turning = from < 0 ? clamp((part - 0.22) / 0.78) : part;
    const ways = Array.from({ length: LEAVES }, (_, leaf) => {
      const own = clamp(turning * (1 + 0.11 * (LEAVES - 1)) - 0.11 * leaf);
      return { own, raised: leaf ? 0 : lift * 0.13 * (1 - smooth(own * 5)) };
    });
    const lies = ({ own, raised }: { own: number; raised: number }) => own + raised <= 0.0005;

    parts.push({
      shape: sheet([upperRight, upperRight]),
      kind: 0,
      front: pages[from < 0 || !lies(ways[0]!) ? next : from]![1],
    });
    parts.push({ shape: cut(upperRight, 1), kind: 1 });
    if (from >= 0) {
      const seen = upperLeft.map(([x, z]) => [-x, z] as [number, number]);
      const shape = sheet([seen, seen]);
      // Seen from above its points run the other way round, so what shows is the back.
      parts.push({ shape, kind: 0, front: empty, back: pages[from]![0] });
      parts.push({ shape: cut(upperLeft, -1), kind: 1 });
    }

    // The pages in the air. The outer edge goes first, the lower corner a little before the upper one.
    for (let leaf = 0; leaf < LEAVES; leaf++) {
      const { own, raised } = ways[leaf]!;
      if (lies({ own, raised }) || own >= 1) {
        if (own >= 1 && from < 0 && leaf === LEAVES - 1) {
          const seen = upperLeft.map(([x, z]) => [-x, z] as [number, number]);
          parts.push({ shape: sheet([seen, seen]), kind: 0, front: empty, back: pages[0]![0] });
        }
        continue;
      }
      const rows = Array.from({ length: ROWS + 1 }, (_, r) => {
        const low = 1 - r / ROWS;
        const angles = onRight.map((rest, i) => {
          const s = (i + 0.5) / STEPS;
          const corner = raised * low * low * Math.max(0, s - 0.25) * 1.5;
          const ahead = own + 0.05 * (low - 0.5) * Math.sin(Math.PI * own);
          const turned = smooth(ahead * 1.42 - 0.42 * (1 - s) * (1 - 0.35 * own));
          return mix(rest, Math.PI - onLeft[i]!, clamp(turned + corner));
        });
        return line(angles, fold + 0.0025 + 0.0012 * (LEAVES - leaf));
      });
      parts.push({
        shape: sheet(rows),
        kind: 0,
        front: leaf || from < 0 ? empty : pages[from]![1],
        back: leaf === LEAVES - 1 ? pages[next]![0] : empty,
      });
    }
    return { parts, open: flat };
  }

  return {
    draw(pose: Pose) {
      const { parts, open } = build(pose.place, pose.lift);
      const edge = 1 + OVER;
      const table: Shape = { points: [], corners: [] };
      // The free edge of the cover while it swings, from the right side to the left.
      const reach = open < 1 ? Math.max(0.02, -Math.cos(Math.PI * open) * edge) : edge;
      const covered = (edge - reach) / 2;
      const half = (edge + reach) / 2;
      const mark: [number, number][] = Array.from({ length: 4 }, () => [half, 0]);
      face(
        table,
        [
          [-4, -4, -BOARD],
          [4, -4, -BOARD],
          [4, 4, -BOARD],
          [-4, 4, -BOARD],
        ],
        mark,
      );
      const everything: Part[] = [...parts, { shape: table, kind: 4 }];

      const points: number[] = [];
      const corners: number[] = [];
      const runs = everything.map(({ shape }) => {
        const start = corners.length;
        const first = points.length / 8;
        for (const value of shape.points) points.push(value);
        for (const corner of shape.corners) corners.push(corner + first);
        return [start, corners.length - start] as const;
      });
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.DYNAMIC_DRAW);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(corners), gl.DYNAMIC_DRAW);

      gl.disable(gl.BLEND);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.viewport(0, 0, SHADOW, SHADOW);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(depth);
      gl.drawElements(gl.TRIANGLES, runs.at(-1)![0], gl.UNSIGNED_SHORT, 0);

      const { width, height } = canvas;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      const [cs, ss, ct, st] = [Math.cos(pose.spin), Math.sin(pose.spin), Math.cos(pose.tilt), Math.sin(pose.tilt)];
      // First turned on the table, then tilted away. Column by column.
      gl.uniformMatrix3fv(places.turn, false, [cs, ss * ct, -ss * st, -ss, cs * ct, -cs * st, 0, st, ct]);
      // Closed, the middle of the cover is the middle of the book.
      gl.uniform3f(places.middle, mix(0.5, 0, open), 0, 0.05);
      const scale = (pose.size * 2 * DISTANCE) / (2 * edge);
      gl.uniform4f(places.view, scale, (scale * width) / height, pose.x * 2, pose.y * 2);
      gl.uniform1f(places.open, open);
      gl.uniform1f(places.covered, covered);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, grain);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, shade);
      everything.forEach(({ kind, front = empty, back = empty }, i) => {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, front);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, back);
        gl.uniform1i(places.kind, kind);
        if (kind === 4) gl.enable(gl.BLEND);
        // A side seen edge-on must never shine through the paper that covers it.
        if (kind === 2 || kind === 3) gl.enable(gl.POLYGON_OFFSET_FILL);
        else gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.drawElements(gl.TRIANGLES, runs[i]![1], gl.UNSIGNED_SHORT, runs[i]![0] * 2);
      });
    },
    stop() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
