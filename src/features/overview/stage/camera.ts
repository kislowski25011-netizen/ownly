import type { Extent } from "./arrange";
import { rayAt, type Camera, type ParcelPose, type Vec } from "./painter";

/** The part of the canvas that no text or panel covers, in pixels. */
export type Free = { left: number; top: number; right: number; bottom: number };
export type Look = "time" | "stations" | "spending" | "close";

const PITCH: Record<Look, number> = { time: 0.7, stations: 0.66, spending: 0.27, close: 0.66 };
const LENS = Math.tan((13 * Math.PI) / 180);
/** On a narrow screen the time line is cut off at the right instead of getting tiny. */
const LEAST_IN_TIME = 54;

/** Places the camera so that everything in the extent stands inside the free part. */
export function frame(
  look: Look,
  extent: Extent,
  free: Free,
  width: number,
  height: number,
  day = 0,
): Camera & { scale: number } {
  const pitch = PITCH[look];
  const [wide, high] = [Math.max(80, free.right - free.left), Math.max(80, free.bottom - free.top)];
  const tall = (extent.z1 - extent.z0) * Math.sin(pitch) + extent.top * Math.cos(pitch);
  const [byWidth, byHeight] = [wide / (extent.x1 - extent.x0), (high * 0.97) / tall];
  const scale =
    look === "time"
      ? Math.min(byHeight, Math.max(byWidth, LEAST_IN_TIME))
      : Math.min(byWidth * 0.93, byHeight * (look === "stations" ? 0.93 : 1), look === "close" ? 260 : 118);
  const seen = wide / scale;
  // The line for the chosen day first crosses the picture. Only then does the floor move along.
  const x =
    look === "time"
      ? extent.x0 + Math.max(seen, 1) / 2 + Math.max(0, day - extent.x0 - seen * 0.62)
      : (extent.x0 + extent.x1) / 2;
  const middle = (free.top + free.bottom) / 2 + (extent.top * Math.cos(pitch) * scale) / 2;
  return {
    x,
    y: 0,
    z: (extent.z0 + extent.z1) / 2,
    yaw: look === "spending" ? 0.2 : 0,
    pitch,
    distance: height / 2 / LENS / scale,
    left: (free.left + free.right) / width - 1,
    up: 1 - (2 * middle) / height,
    scale,
  };
}

/** The parcel under a point, the nearest one. A little larger than drawn, so that a finger meets it. */
export function parcelAt<P extends ParcelPose>(
  camera: Camera,
  parcels: Iterable<P>,
  x: number,
  y: number,
  width: number,
  height: number,
  extra: number,
): P | null {
  const { eye, way } = rayAt(camera, x, y, width, height);
  let best: P | null = null;
  let nearest = Infinity;
  for (const p of parcels) {
    if (p.size < 0.5) continue;
    const [c, s] = [Math.cos(p.turn), Math.sin(p.turn)];
    const turned = (v: Vec): Vec => [c * v[0] - s * v[2], v[1], s * v[0] + c * v[2]];
    const from = turned([eye[0] - p.x, eye[1] - p.y - p.h, eye[2] - p.z]);
    const to = turned(way);
    let [near, far] = [-Infinity, Infinity];
    [p.w, p.h, p.d].forEach((half, i) => {
      const [a, b] = [(-half - extra - from[i]!) / to[i]!, (half + extra - from[i]!) / to[i]!];
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
    });
    if (near < far && near > 0 && near < nearest) [best, nearest] = [p, near];
  }
  return best;
}
