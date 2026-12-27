/**
 * Draws any moment of the film, also those between two pictures.
 *
 * The film has few pictures. For each pair of neighbours a file says where every point of one picture is in the other
 * (scripts/film/motion.py). The graphics card lays both pictures on a net, pulls each net towards the wanted moment
 * and fades from one to the other. So everything keeps moving, no matter how slowly someone scrolls.
 */

export type Cut = {
  folder: string;
  /** Size of the net between the pictures, as in scripts/film/motion.py. */
  columns: number;
  rows: number;
  /** Where on the way (0 to 1) each picture was taken. */
  places: number[];
};

const VERTEX = `
attribute vec2 point;
attribute vec4 way;
uniform float part;
uniform vec4 cover;
varying vec2 spot;
varying float torn;
void main() {
  spot = point;
  torn = way.w;
  vec2 at = (point + way.xy * part) * cover.xy + cover.zw;
  gl_Position = vec4(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.9 - way.z * 1.8, 1.0);
}`;
/** Where the net tears, the picture below comes through. Towards its edges the upper picture fades out, because the net may end inside the window there. */
const FRAGMENT = `
precision mediump float;
varying vec2 spot;
varying float torn;
uniform sampler2D picture;
uniform float strength;
uniform float soft;
void main() {
  vec2 near = min(spot, 1.0 - spot);
  float edge = mix(1.0, smoothstep(0.0, 0.06, min(near.x, near.y)), soft);
  edge *= 1.0 - smoothstep(0.1, 0.7, torn);
  gl_FragColor = vec4(texture2D(picture, spot).rgb, 1.0) * strength * edge;
}`;

/** So many pictures stay ready on the graphics card around the current place. */
const KEPT = 20;
const AHEAD = 8;

/** The whole way of each picture's points, per pair: first picture to second, then second to first. */
async function readMotion(url: string, { columns, rows, places }: Cut) {
  const answer = await fetch(url);
  if (!answer.ok || !answer.body) throw new Error("no motion");
  const bytes = new Uint8Array(
    await new Response(answer.body.pipeThrough(new DecompressionStream("deflate"))).arrayBuffer(),
  );
  const wide = columns + 1;
  const plane = wide * (rows + 1);
  const net = plane * 4;
  const nets: Float32Array[] = [];
  for (let start = 0; nets.length < (places.length - 1) * 2; start += net * 2) {
    const values = new Int16Array(net);
    const ways = new Float32Array(net);
    for (let i = 0; i < net; i++) {
      const inPlane = i % plane;
      const before = inPlane % wide ? values[i - 1]! : inPlane ? values[i - wide]! : 0;
      values[i] = before + (bytes[start + i]! | (bytes[start + net + i]! << 8));
      const kind = (i / plane) | 0;
      ways[inPlane * 4 + kind] = values[i]! / (kind < 2 ? 8192 : 255);
    }
    nets.push(ways);
  }
  return nets;
}

export function createPainter(canvas: HTMLCanvasElement, folder: string, cut: Cut, onReady: () => void) {
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: true,
    powerPreference: "high-performance",
  });
  if (!gl) return null;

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
  const uniform = Object.fromEntries(
    ["part", "cover", "strength", "soft"].map((name) => [name, gl.getUniformLocation(program, name)]),
  );
  const pointAt = gl.getAttribLocation(program, "point");
  const wayAt = gl.getAttribLocation(program, "way");
  gl.enableVertexAttribArray(pointAt);

  const { columns, rows, places } = cut;
  const points: number[] = [];
  for (let y = 0; y <= rows; y++) for (let x = 0; x <= columns; x++) points.push(x / columns, y / rows);
  const corners: number[] = [];
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < columns; x++) {
      const a = y * (columns + 1) + x;
      const b = a + columns + 1;
      corners.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const store = (target: number, data: AllowSharedBufferSource) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(target, buffer);
    gl.bufferData(target, data, gl.STATIC_DRAW);
    return buffer;
  };
  store(gl.ARRAY_BUFFER, new Float32Array(points));
  gl.vertexAttribPointer(pointAt, 2, gl.FLOAT, false, 0, 0);
  store(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(corners));
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);

  const files: (Blob | undefined)[] = [];
  const textures = new Map<number, WebGLTexture>();
  const decoding = new Set<number>();
  let nets: WebGLBuffer[] = [];
  let around = 0;
  let stopped = false;

  /** Decodes off the main thread and hands the picture to the graphics card before it is needed. */
  async function prepare(index: number) {
    const file = files[index];
    if (!file || textures.has(index) || decoding.has(index)) return;
    decoding.add(index);
    const picture = await createImageBitmap(file).catch(() => undefined);
    decoding.delete(index);
    if (!picture) return;
    if (stopped || !gl) return picture.close();
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, picture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    picture.close();
    textures.set(index, texture);
    if (textures.size > KEPT) {
      const [farthest] = [...textures.keys()].sort((a, b) => Math.abs(b - around) - Math.abs(a - around));
      gl.deleteTexture(textures.get(farthest!)!);
      textures.delete(farthest!);
    }
    onReady();
  }

  const lookAhead = () => {
    void prepare(around);
    for (let i = 1; i <= AHEAD; i++) {
      void prepare(around + i);
      void prepare(around - i);
    }
  };

  /** The prepared picture closest to `index` in one direction, or -1. */
  const nearest = (index: number, direction: 1 | -1) => {
    let i = index;
    while (i >= 0 && i < places.length && !textures.has(i)) i += direction;
    return textures.has(i) ? i : -1;
  };

  function lay(index: number, net: number, part: number, strength: number, soft: 0 | 1) {
    // Within one picture the nearer point wins. The next picture lies on top as a whole.
    gl!.clear(gl!.DEPTH_BUFFER_BIT);
    gl!.bindTexture(gl!.TEXTURE_2D, textures.get(index)!);
    if (nets[net]) {
      gl!.enableVertexAttribArray(wayAt);
      gl!.bindBuffer(gl!.ARRAY_BUFFER, nets[net]);
      gl!.vertexAttribPointer(wayAt, 4, gl!.FLOAT, false, 0, 0);
    } else {
      gl!.disableVertexAttribArray(wayAt);
      gl!.vertexAttrib4f(wayAt, 0, 0, 0, 0);
    }
    gl!.uniform1f(uniform.part!, part);
    gl!.uniform1f(uniform.strength!, strength);
    gl!.uniform1f(uniform.soft!, soft);
    gl!.drawElements(gl!.TRIANGLES, corners.length, gl!.UNSIGNED_SHORT, 0);
  }

  return {
    /** The place of the picture closest to `at`. */
    closest: (at: number) =>
      places.reduce((best, place) => (Math.abs(place - at) < Math.abs(best - at) ? place : best)),
    /**
     * Draws the moment `at` (0 to 1). `cover` is the picture's width and height and its left and upper edge,
     * all as parts of the canvas. Returns false while there is nothing to draw.
     */
    draw(at: number, cover: [number, number, number, number]) {
      let index = 0;
      while (index < places.length - 2 && places[index + 1]! <= at) index++;
      if (index !== around) {
        around = index;
        lookAhead();
      }
      const before = nearest(index, -1);
      const after = nearest(index + 1, 1);
      if (before < 0 && after < 0) return false;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform4f(uniform.cover!, ...cover);
      gl.disable(gl.BLEND);
      if (before < 0 || after < 0) {
        lay(Math.max(before, after), -1, 0, 1, 0);
        return true;
      }
      const part = Math.min(1, Math.max(0, (at - places[before]!) / (places[after]! - places[before]!)));
      // The net only knows the way to the direct neighbour. While pictures are missing, they just fade.
      const pair = after === before + 1 ? before * 2 : -1;
      lay(before, -1, 0, 1, 0);
      gl.enable(gl.BLEND);
      if (pair >= 0) lay(before, pair, part, 1, 0);
      lay(after, pair < 0 ? -1 : pair + 1, 1 - part, part, pair < 0 ? 0 : 1);
      return true;
    },
    async load() {
      const motion = readMotion(`${folder}/${cut.folder}.bin`, cut)
        .then((ways) => {
          if (stopped) return;
          nets = ways.map((way) => store(gl.ARRAY_BUFFER, way));
          onReady();
        })
        // Without it the pictures only fade into each other.
        .catch(() => undefined);
      // First every eighth picture, then the gaps, so one can scroll early.
      const waiting = [8, 4, 2, 1].flatMap((step) =>
        places.map((_, i) => i).filter((i) => i % step === 0 && (step === 8 || i % (step * 2) !== 0)),
      );
      const worker = async () => {
        for (let i = waiting.shift(); i !== undefined && !stopped; i = waiting.shift()) {
          const answer = await fetch(`${folder}/${cut.folder}/${String(i).padStart(3, "0")}.webp`).catch(
            () => undefined,
          );
          // A picture that does not arrive is left out, its neighbour stands in.
          if (!answer?.ok) continue;
          files[i] = await answer.blob();
          if (Math.abs(i - around) <= AHEAD) void prepare(i);
        }
      };
      await Promise.all([motion, ...Array.from({ length: 6 }, worker)]);
    },
    stop() {
      stopped = true;
      for (const texture of textures.values()) gl.deleteTexture(texture);
      textures.clear();
      for (const net of nets) gl.deleteBuffer(net);
    },
  };
}
