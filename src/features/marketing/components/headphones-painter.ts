/**
 * Draws the headphones from the parcel as a model that can be turned and taken apart.
 * The model comes from the same Blender scene as the film (scripts/film/model.py).
 */

export type Pose = {
  /** Turned around the upright and the level axis, in radians. */
  yaw: number;
  pitch: number;
  roll: number;
  /** 0: cups folded flat as in the parcel, 1: as on a head. */
  worn: number;
  /** 0: whole, 1: every part on its own. */
  apart: number;
  /** Height of the headphones as a share of the smaller side of the canvas. */
  size: number;
  /** Where the middle is, as a share of the canvas from its centre. */
  x: number;
  y: number;
};

/** How far each part of a cup moves outwards when it comes apart, in the order of scripts/film/model.py. */
const AWAY = [0.135, 0.098, 0.052, -0.048, 0.004, 0.004, 0, 0, 0];

const VERTEX = `
precision highp float;
attribute vec3 at;
attribute vec3 to;
attribute vec2 more;
uniform mat4 place;
uniform mat3 turn;
uniform vec4 view;
uniform float apart;
uniform float away[9];
varying vec3 normal;
varying vec3 spot;
varying vec3 grain;
varying float light;
varying float kind;
void main() {
  float part = floor(more.y * 255.0 + 0.5);
  kind = part;
  float move = 0.0;
  for (int i = 0; i < 9; i++) if (float(i) == part) move = away[i];
  vec3 local = at * (32767.0 / 64000.0);
  grain = local;
  local.z += move * apart;
  spot = (place * vec4(local, 1.0)).xyz;
  normal = turn * to;
  light = mix(more.x, 1.0, apart * 0.45);
  float depth = 1.5 - spot.z;
  gl_Position = vec4(spot.x * view.x + view.z * depth, spot.y * view.y + view.w * depth, depth - 1.0 - 0.5 * depth, depth);
}`;

/* A bright room with a large window on the left, a narrow light on the right and a floor that throws light back. */
const FRAGMENT = `
precision highp float;
varying vec3 normal;
varying vec3 spot;
varying vec3 grain;
varying float light;
varying float kind;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float panel(vec3 d, vec3 middle, vec3 side, vec3 up, vec2 size, float blur) {
  float ahead = dot(d, middle);
  vec2 q = abs(vec2(dot(d, side), dot(d, up)) / max(ahead, 0.05)) - size;
  return step(0.0, ahead) * (1.0 - smoothstep(-blur, blur, q.x)) * (1.0 - smoothstep(-blur, blur, q.y));
}
vec3 room(vec3 d, float blur) {
  vec3 sky = mix(vec3(0.34, 0.33, 0.32), vec3(0.62, 0.66, 0.72), smoothstep(-0.7, 0.8, d.y));
  float window = panel(d, normalize(vec3(-0.62, 0.55, 0.56)), normalize(vec3(0.67, 0.0, 0.742)), normalize(vec3(0.41, 0.835, -0.37)), vec2(0.5, 0.62), blur);
  float strip = panel(d, normalize(vec3(0.9, 0.2, 0.25)), normalize(vec3(-0.27, 0.0, 0.963)), vec3(0.0, 1.0, 0.0), vec2(0.13, 1.1), blur);
  float top = panel(d, vec3(0.0, 1.0, 0.0), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), vec2(0.8, 0.45), blur + 0.1);
  return sky + window * vec3(2.7, 2.62, 2.5) + strip * vec3(1.7, 1.75, 1.85) + top * vec3(1.0);
}
vec3 film(vec3 c) { return clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  float part = floor(kind + 0.5);
  vec3 n = normalize(normal);
  vec3 eye = normalize(vec3(0.0, 0.0, 1.5) - spot);
  if (dot(n, eye) < 0.0) n = -n;
  vec3 base; float rough; float metal = 0.0; float coat = 0.0;
  if (part < 0.5 || part == 2.0 || part == 7.0) { base = vec3(0.70, 0.62, 0.50); rough = 0.42; coat = 1.0; }
  else if (part == 1.0 || part == 5.0 || part == 6.0) { base = vec3(0.70, 0.46, 0.19); rough = 0.2; metal = 1.0; }
  else if (part == 4.0) { base = vec3(0.045, 0.034, 0.028); rough = 0.5; }
  else {
    float fine = noise(grain * 1100.0) * 0.6 + noise(grain * 520.0) * 0.4;
    base = vec3(0.27, 0.095, 0.03) * (0.86 + 0.24 * fine);
    rough = 0.5;
    vec3 bend = vec3(noise(grain * 900.0 + 3.0), noise(grain * 900.0 + 17.0), noise(grain * 900.0 + 31.0)) - 0.5;
    n = normalize(n + bend * 0.22);
  }
  vec3 back = reflect(-eye, n);
  float edge = pow(1.0 - max(dot(n, eye), 0.0), 5.0);
  float sun = max(dot(n, normalize(vec3(-0.55, 0.62, 0.56))), 0.0);
  float open = light * light * (3.0 - 2.0 * light);
  vec3 soft = mix(vec3(0.33, 0.31, 0.29), vec3(0.62, 0.65, 0.70), n.y * 0.5 + 0.5) + sun * vec3(1.02, 0.98, 0.92) * mix(0.55, 1.0, open);
  vec3 shine = room(back, rough) * mix(0.25, 1.0, open);
  vec3 color = base * soft * open * (1.0 - metal);
  color += shine * mix(vec3(0.035 + 0.2 * edge * (1.0 - rough)), base + (1.0 - base) * edge * 0.6, metal);
  color += coat * room(back, 0.07) * (0.03 + 0.5 * edge) * mix(0.2, 1.0, open);
  color = pow(film(color * 0.86), vec3(1.0 / 2.2));
  gl_FragColor = vec4(color, 1.0);
}`;

type Matrix = number[];
const multiply = (a: Matrix, b: Matrix): Matrix =>
  Array.from({ length: 16 }, (_, i) => {
    const row = i % 4;
    const column = i - row;
    return (
      a[row]! * b[column]! + a[row + 4]! * b[column + 1]! + a[row + 8]! * b[column + 2]! + a[row + 12]! * b[column + 3]!
    );
  });
const move = (x: number, y: number, z: number): Matrix => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
/** Turns around one axis: 0 is level, 1 upright, 2 points at the viewer. */
function turn(axis: 0 | 1 | 2, angle: number): Matrix {
  const m = move(0, 0, 0);
  const a = (axis + 1) % 3;
  const b = (axis + 2) % 3;
  m[a * 5] = m[b * 5] = Math.cos(angle);
  m[a * 4 + b] = Math.sin(angle);
  m[b * 4 + a] = -Math.sin(angle);
  return m;
}

/** Resolves to null where the browser cannot draw it. */
export async function createHeadphones(canvas: HTMLCanvasElement, url: string) {
  const answer = await fetch(url);
  if (!answer.ok || !answer.body) return null;
  const data = await new Response(answer.body.pipeThrough(new DecompressionStream("deflate"))).arrayBuffer();
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, powerPreference: "high-performance" });
  if (!gl) return null;

  const [points, corners, cup] = new Uint32Array(data, 0, 3) as unknown as [number, number, number];
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(data, 12, points * 12), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(data, 12 + points * 12, corners * 2), gl.STATIC_DRAW);
  for (const [name, count, type, start] of [
    ["at", 3, gl.SHORT, 0],
    ["to", 3, gl.BYTE, 6],
    ["more", 2, gl.UNSIGNED_BYTE, 9],
  ] as const) {
    const place = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, count, type, true, 12, start);
  }
  const at = (name: string) => gl.getUniformLocation(program, name);
  const [place, turned, view, apart] = [at("place"), at("turn"), at("view"), at("apart")];
  gl.uniform1fv(at("away"), AWAY);
  gl.enable(gl.DEPTH_TEST);

  function part(m: Matrix, start: number, count: number, open: number) {
    gl!.uniformMatrix4fv(place, false, m);
    gl!.uniformMatrix3fv(turned, false, [m[0]!, m[1]!, m[2]!, m[4]!, m[5]!, m[6]!, m[8]!, m[9]!, m[10]!]);
    gl!.uniform1f(apart, open);
    gl!.drawElements(gl!.TRIANGLES, count, gl!.UNSIGNED_SHORT, start * 2);
  }

  return {
    draw(pose: Pose) {
      const { width, height } = canvas;
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // The headphones are about 0.4 high and stand 1.5 away.
      const scale = (pose.size * Math.min(width, height) * 1.5 * 2) / 0.4;
      gl.uniform4f(view, scale / width, scale / height, pose.x * 2, pose.y * 2);
      const all = multiply(
        multiply(turn(2, pose.roll), multiply(turn(0, pose.pitch), turn(1, pose.yaw))),
        move(0, -0.075, 0),
      );
      part(all, cup, corners - cup, 0);
      for (const side of [-1, 1]) {
        const swing = side * (0.3 + (Math.PI / 2 - 0.34) * pose.worn);
        part(
          multiply(multiply(all, move(side * 0.122, -0.03, 0)), multiply(turn(1, swing), turn(0, -0.07))),
          0,
          cup,
          pose.apart,
        );
      }
    },
    stop() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
