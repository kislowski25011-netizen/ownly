"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import { cn } from "@/lib/utils";

/*
 * An open, empty parcel as a line drawing. The flap next to the pointer lifts. Drawn after the rules of Hairline by
 * Lucas Marques (MIT, .claude/skills/hairline-create): solid pieces painted from back to front, one bright stroke, hits
 * tested against the resting pose, springs that sleep when nothing moves.
 */
type Point = [x: number, y: number, z: number];
type Screen = [x: number, y: number];

const W = 62;
const D = 48;
const H = 38;
const FLAP = 25;
const SCALE = 1.62;

/** The two to one view: x runs down to the right, y down to the left, z up. */
const project = ([x, y, z]: Point): Screen => [
  112 + (x - y) * Math.SQRT1_2 * SCALE,
  70 + (x + y) * Math.SQRT1_2 * 0.5 * SCALE - (z - H) * 0.866 * SCALE,
];

/** A closed outline with small round corners. */
function outline(points: Screen[], radius = 3) {
  const n = points.length;
  const near = ([ax, ay]: Screen, [bx, by]: Screen) => {
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const t = Math.min(radius, length / 2) / length;
    return `${(ax + (bx - ax) * t).toFixed(1)} ${(ay + (by - ay) * t).toFixed(1)}`;
  };
  const parts = points.map((p, i) => {
    const before = points[(i + n - 1) % n]!;
    const after = points[(i + 1) % n]!;
    return `${i ? "L" : "M"}${near(p, before)}Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${near(p, after)}`;
  });
  return `${parts.join("")}Z`;
}
const line = (...points: Point[]) =>
  `M${points
    .map((p) =>
      project(p)
        .map((v) => v.toFixed(1))
        .join(" "),
    )
    .join("L")}`;

/** Each flap has its edge, the way it opens and its own resting angle, so the parcel never looks like a plan. */
const FLAPS: { a: Point; b: Point; out: [number, number]; rest: number; lifted: number }[] = [
  { a: [0, 0, H], b: [W, 0, H], out: [0, -1], rest: 34, lifted: 4 },
  { a: [0, 0, H], b: [0, D, H], out: [-1, 0], rest: 58, lifted: 16 },
  { a: [0, D, H], b: [W, D, H], out: [0, 1], rest: 118, lifted: 74 },
  { a: [W, 0, H], b: [W, D, H], out: [1, 0], rest: 104, lifted: 62 },
];
const flap = (i: number, angle: number) => {
  const { a, b, out } = FLAPS[i]!;
  const rad = (angle * Math.PI) / 180;
  const tip = ([x, y, z]: Point): Point => [
    x + out[0] * FLAP * Math.sin(rad),
    y + out[1] * FLAP * Math.sin(rad),
    z + FLAP * Math.cos(rad),
  ];
  return outline([a, b, tip(b), tip(a)].map(project));
};
/** Where the pointer looks for a flap: the middle of each one at rest. */
const TARGETS = FLAPS.map(({ a, b, out }) =>
  project([(a[0] + b[0]) / 2 + out[0] * 12, (a[1] + b[1]) / 2 + out[1] * 12, H]),
);
const OPENING = outline(
  (
    [
      [0, 0, H],
      [W, 0, H],
      [W, D, H],
      [0, D, H],
    ] as Point[]
  ).map(project),
  2,
);
const FRONT = outline(
  (
    [
      [0, D, H],
      [W, D, H],
      [W, 0, H],
      [W, 0, 0],
      [W, D, 0],
      [0, D, 0],
    ] as Point[]
  ).map(project),
);

export function EmptyParcel({ className }: { className?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const state = useRef({ x: FLAPS.map((f) => f.rest), v: FLAPS.map(() => 0), picked: -1, frame: 0, last: 0 });
  useEffect(() => {
    const s = state.current;
    return () => {
      cancelAnimationFrame(s.frame);
      s.frame = 0;
    };
  }, []);

  const step = (now: number) => {
    const s = state.current;
    const dt = Math.min(0.032, (now - s.last) / 1000);
    s.last = now;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let moving = false;
    FLAPS.forEach((f, i) => {
      const target = i === s.picked ? f.lifted : f.rest;
      if (still) s.x[i] = target;
      s.v[i]! += ((target - s.x[i]!) * 100 - s.v[i]! * 14) * dt;
      s.x[i]! += s.v[i]! * dt;
      if (Math.abs(target - s.x[i]!) + Math.abs(s.v[i]!) < 0.1) {
        s.x[i] = target;
        s.v[i] = 0;
      } else moving = true;
      svg.current?.querySelector(`[data-flap="${i}"]`)?.setAttribute("d", flap(i, s.x[i]!));
    });
    s.frame = moving ? requestAnimationFrame(step) : 0;
  };
  const pick = (index: number) => {
    const s = state.current;
    if (s.picked === index) return;
    s.picked = index;
    svg.current?.querySelectorAll("[data-flap]").forEach((el, i) => {
      el.toggleAttribute("data-on", i === (index < 0 ? 2 : index));
    });
    if (s.frame) return;
    s.last = performance.now();
    s.frame = requestAnimationFrame(step);
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * 240;
    const y = ((e.clientY - box.top) / box.height) * 190;
    const far = TARGETS.map(([tx, ty]) => Math.hypot(tx - x, ty - y));
    pick(far.indexOf(Math.min(...far)));
  };

  const flapClass = "fill-canvas stroke-control transition-[stroke] duration-200 data-[on]:stroke-accent-mark";
  const drawFlap = (i: number) => (
    <path key={i} data-flap={i} data-on={i === 2 ? "" : undefined} d={flap(i, FLAPS[i]!.rest)} className={flapClass} />
  );
  return (
    <svg
      ref={svg}
      viewBox="0 0 240 190"
      aria-hidden
      className={cn("w-52 overflow-visible", className)}
      strokeWidth="1.6"
      strokeLinejoin="round"
      strokeLinecap="round"
      onPointerMove={onMove}
      onPointerLeave={() => pick(-1)}
    >
      {drawFlap(0)}
      {drawFlap(1)}
      <path d={OPENING} className="fill-canvas stroke-control" />
      <path d={line([0, 0, H], [0, 0, 0])} className="fill-none stroke-track" />
      <path d={FRONT} className="fill-canvas stroke-control" />
      <path d={line([W, D, H - 3], [W, D, 3])} className="fill-none stroke-track" />
      {drawFlap(2)}
      {drawFlap(3)}
    </svg>
  );
}
