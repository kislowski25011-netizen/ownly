/**
 * Draws any moment of the film, also those between two pictures.
 *
 * The film has few pictures. A file from the same 3D scene (scripts/film/motion.py) says how the picture's points move
 * from one to the next, and what shape the parcel and its flaps have. For the wanted moment the graphics card lays out
 * the ground as a net and the parcel as plain boards, and looks up every pixel in both pictures. Where something stood in
 * front of it in one of them, only the other one counts. So edges stay sharp at every pixel of scrolling.
 */

export type Cut = {
  folder: string;
  /** Size of the net over the ground, as in scripts/film/motion.py. */
  columns: number;
  rows: number;
  /** Where on the way (0 to 1) each picture was taken. */
  places: number[];
};

/** The parcel's parts that turn on their own: the box and its four flaps. */
const PARTS = 5;

/* Every point is given as it lies in the first and in the second picture: x and y from 0 to 1, then how near it is. */
const PLACE = `
uniform float part;
uniform vec4 cover;
out vec3 first;
out vec3 second;
void place(vec3 one, vec3 two, float depth) {
  first = one;
  second = two;
  vec3 at = mix(one, two, part);
  at.xy = at.xy * cover.xy + cover.zw;
  gl_Position = vec4(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 1.0 - at.z * 0.4, 1.0) * depth;
}`;
const GROUND_VERTEX = `#version 300 es
in vec2 point;
in vec4 way;
${PLACE}
void main() {
  // The net reaches beyond the picture. What comes in from the side is in the second picture only.
  vec2 wide = point + (step(0.9999, point) - step(point, vec2(0.0001))) * 0.2;
  place(vec3(wide, way.z), vec3(wide + way.xy, way.w), 1.0);
}`;
const PARCEL_VERTEX = `#version 300 es
in vec4 spot;
uniform mat4 one[${PARTS}];
uniform mat4 two[${PARTS}];
${PLACE}
vec4 look(vec4 p) { float w = max(p.w, 0.05); return vec4(p.x / w * 0.5 + 0.5, 0.5 - p.y / w * 0.5, 1.0 / w, w); }
void main() {
  int which = int(spot.w);
  vec4 a = look(one[which] * vec4(spot.xyz, 1.0));
  vec4 b = look(two[which] * vec4(spot.xyz, 1.0));
  place(a.xyz, b.xyz, mix(a.w, b.w, part));
}`;
const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec3 first;
in vec3 second;
uniform sampler2D before;
uniform sampler2D after;
uniform sampler2D depthBefore;
uniform sampler2D depthAfter;
uniform float part;
uniform float known;
uniform float careful;
uniform float calm;
uniform vec2 texel;
out vec4 color;
/** 1 if a picture shows this point, 0 if it lies outside or behind something. */
float shows(sampler2D depths, vec3 at) {
  vec2 inner = min(at.xy, 1.0 - at.xy);
  if (min(inner.x, inner.y) < 0.0) return 0.0;
  // Two centimetres of play.
  float own = 1.0 - at.z * 0.2 - 0.0006 - 0.004 * at.z * at.z;
  vec2 p = vec2(at.x, 1.0 - at.y);
  float free = 0.0;
  free += step(own, texture(depths, p + texel).r);
  free += step(own, texture(depths, p - texel).r);
  free += step(own, texture(depths, p + texel * vec2(1.0, -1.0)).r);
  free += step(own, texture(depths, p - texel * vec2(1.0, -1.0)).r);
  // The ground keeps away from the edge of what covers it. The parcel's own edges may lie half outside.
  return careful > 0.5 ? step(3.5, free) : step(0.5, free);
}
/** How much room a face takes here. The sign says which of its sides is seen. */
float room(vec2 at) {
  vec2 x = dFdx(at);
  vec2 y = dFdy(at);
  return x.x * y.y - x.y * y.x;
}
/** Reads between the points of a picture without making it soft (Catmull-Rom, in five steps). */
vec3 crisp(sampler2D picture, vec2 at) {
  vec2 size = vec2(textureSize(picture, 0));
  vec2 p = at * size;
  vec2 middle = floor(p - 0.5) + 0.5;
  vec2 f = p - middle;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w12 = 1.0 - w0 - w3;
  vec2 near = (middle + (w12 - w1) / w12) / size;
  vec2 low = (middle - 1.0) / size;
  vec2 high = (middle + 2.0) / size;
  vec4 sum = vec4(textureLod(picture, near, 0.0).rgb, 1.0) * w12.x * w12.y;
  sum += vec4(textureLod(picture, vec2(near.x, low.y), 0.0).rgb, 1.0) * w12.x * w0.y;
  sum += vec4(textureLod(picture, vec2(near.x, high.y), 0.0).rgb, 1.0) * w12.x * w3.y;
  sum += vec4(textureLod(picture, vec2(low.x, near.y), 0.0).rgb, 1.0) * w0.x * w12.y;
  sum += vec4(textureLod(picture, vec2(high.x, near.y), 0.0).rgb, 1.0) * w3.x * w12.y;
  return clamp(sum.rgb / sum.a, 0.0, 1.0);
}
void main() {
  float share = part;
  if (known > 0.5) {
    // Two pictures on top of each other are softer than one. So the nearer one is taken alone, except around the middle,
    // where one fades into the other. Once the camera stands still, only one of them is left.
    float turn = mix(smoothstep(0.32, 0.68, part), step(0.5, part), calm);
    float a = (1.0 - turn + 0.0002) * shows(depthBefore, first);
    float b = (turn + 0.0002) * shows(depthAfter, second);
    if (careful < 0.5) {
      // A flap that shows its other side in one of the pictures, or only its edge, has nothing to read there.
      float now = room(mix(first.xy, second.xy, part));
      a *= smoothstep(0.05, 0.3, room(first.xy) / now);
      b *= smoothstep(0.05, 0.3, room(second.xy) / now);
    }
    if (a + b > 0.0001) share = b / (a + b);
  }
  // Most of the way only one picture counts. The other one is not read then, which halves the work.
  vec3 seen = vec3(0.0);
  if (share < 0.998) seen += crisp(before, first.xy) * (share < 0.002 ? 1.0 : 1.0 - share);
  if (share > 0.002) seen += crisp(after, second.xy) * (share < 0.998 ? share : 1.0);
  color = vec4(seen, 1.0);
}`;
const DEPTH_FRAGMENT = `#version 300 es
precision mediump float;
void main() {}`;

/** What the last step reads, in the order of the texture units. */
const PICTURES = ["before", "after", "depthBefore", "depthAfter"];
const PLAIN: Cover = [1, 1, 0, 0];

type Cover = [number, number, number, number];
const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** So many pictures stay ready on the graphics card around the current place. */
const KEPT = 12;
const AHEAD = 5;

async function readMotion(url: string, { columns, rows, places }: Cut) {
  const answer = await fetch(url);
  if (!answer.ok || !answer.body) throw new Error("no motion");
  const data = await new Response(answer.body.pipeThrough(new DecompressionStream("deflate"))).arrayBuffer();
  const [points, corners, pictures] = new Uint32Array(data, 0, 3);
  if (pictures !== places.length) throw new Error("another film");
  let at = 12;
  const parcel = new Float32Array(data, at, points! * 4);
  const parcelCorners = new Uint16Array(data, (at += parcel.byteLength), corners!);
  at += parcelCorners.byteLength;
  // The numbers before may end between two floats.
  const matrices = new Float32Array(data.slice(at, (at += places.length * PARTS * 64)));

  const bytes = new Uint8Array(data, at);
  const wide = columns + 1;
  const plane = wide * (rows + 1);
  const net = plane * 4;
  const nets: Float32Array[] = [];
  for (let start = 0; nets.length < places.length - 1; start += net * 2) {
    const values = new Int16Array(net);
    const ways = new Float32Array(net);
    for (let i = 0; i < net; i++) {
      const inPlane = i % plane;
      const previous = inPlane % wide ? values[i - 1]! : inPlane ? values[i - wide]! : 0;
      values[i] = previous + (bytes[start + i]! | (bytes[start + net + i]! << 8));
      ways[inPlane * 4 + ((i / plane) | 0)] = values[i]! / 8192;
    }
    nets.push(ways);
  }
  return { parcel, parcelCorners, matrices, nets };
}

export function createPainter(canvas: HTMLCanvasElement, folder: string, cut: Cut, onReady: () => void) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "high-performance" });
  if (!gl) return null;
  const { columns, rows, places } = cut;

  function build(vertex: string, fragment: string) {
    const program = gl!.createProgram();
    for (const [kind, source] of [
      [gl!.VERTEX_SHADER, vertex],
      [gl!.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl!.createShader(kind)!;
      gl!.shaderSource(shader, source);
      gl!.compileShader(shader);
      gl!.attachShader(program, shader);
    }
    gl!.bindAttribLocation(program, 0, vertex === GROUND_VERTEX ? "point" : "spot");
    gl!.bindAttribLocation(program, 1, "way");
    gl!.linkProgram(program);
    if (!gl!.getProgramParameter(program, gl!.LINK_STATUS)) return null;
    gl!.useProgram(program);
    PICTURES.forEach((name, i) => gl!.uniform1i(gl!.getUniformLocation(program, name), i));
    const names = ["part", "cover", "known", "careful", "calm", "texel", "one", "two"];
    return { program, at: Object.fromEntries(names.map((name) => [name, gl!.getUniformLocation(program, name)])) };
  }
  const ground = build(GROUND_VERTEX, FRAGMENT);
  const box = build(PARCEL_VERTEX, FRAGMENT);
  const boxDepth = build(PARCEL_VERTEX, DEPTH_FRAGMENT);
  if (!ground || !box || !boxDepth) return null;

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
  /** One way of reading points: the numbers per point for each of the first places in the shader. */
  const shape = (indices: Uint16Array, ...parts: [WebGLBuffer | null, number][]) => {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    parts.forEach(([buffer, size], i) => {
      if (!buffer) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 0, 0);
    });
    store(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bindVertexArray(null);
    return { array, count: indices.length };
  };
  const netCorners = new Uint16Array(corners);
  const netPoints = store(gl.ARRAY_BUFFER, new Float32Array(points));
  const flat = shape(netCorners, [netPoints, 2]);

  /** How near the parcel is in the first and in the second picture. */
  const depthWidth = columns >= rows ? 1280 : 720;
  const depthHeight = columns >= rows ? 720 : 1280;
  const depths = [0, 1].map(() => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, depthWidth, depthHeight);
    for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, side, gl.NEAREST);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
    gl.drawBuffers([gl.NONE]);
    return { texture, frame };
  });
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);

  const files: (Blob | undefined)[] = [];
  const textures = new Map<number, WebGLTexture>();
  const decoding = new Set<number>();
  let motion: { nets: ReturnType<typeof shape>[]; parcel: ReturnType<typeof shape>; matrices: Float32Array } | null =
    null;
  /** The pair whose depths are written. */
  let measured = -1;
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
    gl.activeTexture(gl.TEXTURE0);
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

  /** Lays out ground or parcel for one moment between the pictures of a pair. */
  function lay({ program, at }: NonNullable<typeof ground>, pair: number, part: number, cover: Cover, calm = 0) {
    const { nets, parcel, matrices } = motion!;
    const onGround = program === ground!.program;
    const { array, count } = onGround ? nets[pair]! : parcel;
    const reach = onGround ? 1.2 : 0.7;
    gl!.useProgram(program);
    gl!.uniform1f(at.part!, part);
    gl!.uniform4f(at.cover!, ...cover);
    gl!.uniform1f(at.known!, 1);
    gl!.uniform1f(at.careful!, onGround ? 1 : 0);
    gl!.uniform1f(at.calm!, calm);
    gl!.uniform2f(at.texel!, reach / depthWidth, reach / depthHeight);
    if (!onGround) {
      gl!.uniformMatrix4fv(at.one!, false, matrices, pair * PARTS * 16, PARTS * 16);
      gl!.uniformMatrix4fv(at.two!, false, matrices, (pair + 1) * PARTS * 16, PARTS * 16);
    }
    gl!.bindVertexArray(array);
    gl!.drawElements(gl!.TRIANGLES, count, gl!.UNSIGNED_SHORT, 0);
  }

  function show(before: number, after: number, part: number, cover: Cover, calm: number) {
    // How things move is known between direct neighbours only. While pictures are missing, they just fade.
    const known = motion !== null && after === before + 1;
    if (known && measured !== before) {
      measured = before;
      gl!.viewport(0, 0, depthWidth, depthHeight);
      depths.forEach(({ frame }, i) => {
        // Nothing may be bound for reading while it is written.
        gl!.activeTexture(gl!.TEXTURE2 + i);
        gl!.bindTexture(gl!.TEXTURE_2D, null);
        gl!.bindFramebuffer(gl!.FRAMEBUFFER, frame);
        gl!.clear(gl!.DEPTH_BUFFER_BIT);
        lay(boxDepth!, before, i, PLAIN);
      });
    }
    [textures.get(before)!, textures.get(after)!, depths[0]!.texture, depths[1]!.texture].forEach((texture, i) => {
      gl!.activeTexture(gl!.TEXTURE0 + i);
      gl!.bindTexture(gl!.TEXTURE_2D, texture);
    });
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
    gl!.viewport(0, 0, canvas.width, canvas.height);
    gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT);
    if (known) {
      lay(ground!, before, part, cover, calm);
      return lay(box!, before, part, cover, calm);
    }
    gl!.useProgram(ground!.program);
    gl!.uniform1f(ground!.at.part!, part);
    gl!.uniform4f(ground!.at.cover!, ...cover);
    gl!.uniform1f(ground!.at.known!, 0);
    gl!.bindVertexArray(flat.array);
    gl!.vertexAttrib4f(1, 0, 0, 0, 0);
    gl!.drawElements(gl!.TRIANGLES, flat.count, gl!.UNSIGNED_SHORT, 0);
  }

  return {
    /**
     * Draws the moment `at` (0 to 1). `cover` is the picture's width and height and its left and upper edge,
     * all as parts of the canvas. `calm` goes to 1 when the camera stands still. Returns false while there is nothing to draw.
     */
    draw(at: number, cover: Cover, calm: number) {
      let index = 0;
      while (index < places.length - 2 && places[index + 1]! <= at) index++;
      if (index !== around) {
        around = index;
        lookAhead();
      }
      const before = nearest(index, -1);
      const after = nearest(index + 1, 1);
      if (before < 0 && after < 0) return false;
      if (before < 0 || after < 0) {
        const only = Math.max(before, after);
        show(only, only, 0, cover, calm);
      } else show(before, after, clamp((at - places[before]!) / (places[after]! - places[before]!)), cover, calm);
      return true;
    },
    async load() {
      const moving = readMotion(`${folder}/${cut.folder}.bin`, cut)
        .then(({ parcel, parcelCorners, matrices, nets }) => {
          if (stopped) return;
          motion = {
            matrices,
            parcel: shape(parcelCorners, [store(gl.ARRAY_BUFFER, parcel), 4]),
            nets: nets.map((net) => shape(netCorners, [netPoints, 2], [store(gl.ARRAY_BUFFER, net), 4])),
          };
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
      await Promise.all([moving, ...Array.from({ length: 6 }, worker)]);
    },
    stop() {
      stopped = true;
      for (const texture of textures.values()) gl.deleteTexture(texture);
      textures.clear();
      for (const { texture, frame } of depths) {
        gl.deleteTexture(texture);
        gl.deleteFramebuffer(frame);
      }
      motion?.nets.forEach(({ array }) => gl.deleteVertexArray(array));
      motion = null;
    },
  };
}
