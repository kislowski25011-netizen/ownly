import { gsap } from "gsap";
import type { Tone } from "@/features/orders/lifeline";
import type { Item } from "../scene";
import { atDay, DAY, type Arrangement, type Extent, type Sign, floorLines } from "./arrange";
import { frame, parcelAt, type Free, type Look } from "./camera";
import {
  createPainter,
  LABEL_COLUMNS,
  LABEL_ROWS,
  project,
  type Camera,
  type Mark,
  type ParcelPose,
  type Vec,
} from "./painter";

type Pose = ParcelPose & { id: string; lift: number; r: number; g: number; b: number; home: { x: number; z: number } };
type Placed = Sign & { element: HTMLElement; wide?: number };
export type Handlers = {
  /** Null when the floor was pressed. */
  onPick: (id: string | null) => void;
  onHover: (id: string | null) => void;
  /** The time was moved ahead by dragging. */
  onDay: (day: number) => void;
};
export type Show = {
  look: Look;
  arrangement: Arrangement;
  /** Set for the time line, where the floor can be dragged. */
  time: { items: Item[]; reach: number; overText: string; dayText: (day: number) => string } | null;
};
export type Label = { id: string; shop: string; title: string };
export type Stage = NonNullable<ReturnType<typeof createStage>>;

const COLOURS = {
  neutral: "--control",
  accent: "--accent-mark",
  transit: "--transit-mark",
  warning: "--warning-mark",
  danger: "--danger-mark",
  line: "--track",
  pad: "--sunken",
  ink: "--ink",
} as const;
type Colour = { page: Vec; light: Vec };
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/**
 * Everything that moves on the overview: parcels that fly to a new place, a camera that follows, time that can be
 * dragged. It draws only while something changes. All texts exist in the page as well, so this may fail or be hidden.
 */
export function createStage(canvas: HTMLCanvasElement, layer: HTMLElement, reduced: boolean, handlers: Handlers) {
  const painter = createPainter(canvas);
  if (!painter) return null;

  const poses = new Map<string, Pose>();
  const labels = new Map<string, number>();
  let signs: Placed[] = [];
  let shown: Show | null = null;
  let free: Free = { left: 0, top: 0, right: 1, bottom: 1 };
  let [width, height] = [1, 1];
  let sharpness = Math.min(2, window.devicePixelRatio || 1);
  let selected: string | null = null;
  let hovered: string | null = null;
  let waiting = true;
  let stopped = false;
  let first = true;
  /** Moves with everything else: the camera, the day, how far a view has arrived. */
  const camera = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0.6, distance: 20, left: 0, up: 0 };
  const view = { day: 0, lean: 0, tilt: 0, swing: 0, floor: 0, scale: 60 };

  const wake = () => void (waiting = true);
  const seconds = (n: number) => (reduced ? 0 : n);
  const to = (target: object, seconds_: number, vars: gsap.TweenVars) =>
    gsap.to(target, {
      duration: seconds(seconds_),
      overwrite: "auto",
      onUpdate: wake,
      ...vars,
      ...(reduced && { delay: 0 }),
    });

  let colours = readColours();
  function readColours() {
    const probe = document.createElement("span");
    // With a transition the browser would answer with the colour before.
    probe.style.setProperty("transition", "none", "important");
    layer.append(probe);
    const read = (name: string): Colour => {
      probe.style.color = `var(${name})`;
      const page = (getComputedStyle(probe).color.match(/[\d.]+/g) ?? ["0", "0", "0"])
        .slice(0, 3)
        .map((v) => Number(v) / 255) as Vec;
      return { page, light: page.map((v) => linear(v) * 0.92) as Vec };
    };
    const all = Object.fromEntries(Object.entries(COLOURS).map(([key, name]) => [key, read(name)]));
    const dark = getComputedStyle(layer).colorScheme === "dark" || read("--canvas").page[0] < 0.5;
    probe.remove();
    return { ...(all as Record<keyof typeof COLOURS, Colour>), dark };
  }

  const colourOf = (tone: Tone) => {
    const [r, g, b] = colours[tone].light;
    return { r, g, b };
  };

  function draw() {
    const cam: Camera = { ...camera, yaw: camera.yaw + view.lean + view.swing, pitch: camera.pitch + view.tilt };
    const list: ParcelPose[] = [];
    for (const p of poses.values()) list.push({ ...p, y: p.y + p.lift, tape: [p.r, p.g, p.b] });
    const span = Math.max(7, (width / view.scale) * 0.62);
    painter!.draw(cam, list, marks(), { x: camera.x, z: camera.z, w: span, d: span * 0.85 }, { dark: colours.dark });
    const taken = new Map<number, number>();
    for (const s of signs) place(s, cam, taken);
  }

  function marks(): Mark[] {
    if (!shown) return [];
    const list: Mark[] = [];
    const add = (
      kind: Mark["kind"],
      x: number,
      z: number,
      w: number,
      d: number,
      tone: keyof typeof COLOURS,
      alpha: number,
    ) => w > 0.004 && list.push({ kind, x, z, w, d, color: colours[tone].page, alpha: alpha * view.floor });
    for (const f of shown.arrangement.floor) {
      if (f.kind !== "bar") add(f.kind, f.x, f.z, f.w, f.d, f.tone, f.alpha);
    }
    if (shown.time) {
      const now = view.day * DAY;
      for (const { id, tone } of shown.arrangement.spots) {
        const pose = poses.get(id);
        const item = shown.time.items.find((i) => i.id === id);
        if (!pose || !item || item.time!.at === null) continue;
        const { x, z } = pose.home;
        // Colour is the time that is left, or how long the day has been over.
        const over = atDay(item, view.day);
        const [from, until] = x < now ? [x, now] : [now, x];
        add(
          "bar",
          (from + until) / 2,
          z,
          (until - from) / 2,
          0.034,
          over.dull ? "line" : over.over ? over.tone : tone,
          1,
        );
      }
      const { z, d } = floorLines(shown.arrangement.extent.z0);
      add("line", now, z, 0.026, d, "ink", 1);
    }
    return list;
  }

  function place(sign: Placed, cam: Camera, taken: Map<number, number>) {
    // One sign belongs to the line that stands for the chosen day and moves with it.
    const now = sign.id === "now";
    if (now) sign.element.firstElementChild!.textContent = shown!.time!.dayText(Math.round(view.day));
    const crossed = !now && sign.kind === "day" && shown?.time && Math.abs(sign.x / DAY - view.day) < 2.6;
    const { x: exact, y, scale } = project(cam, [now ? view.day * DAY : sign.x, sign.y, sign.z], width, height);
    let x = exact;
    if (sign.kind === "date") {
      // Two dates side by side never cover each other: the right one moves aside. They come from left to right.
      sign.wide ??= sign.element.firstElementChild!.getBoundingClientRect().width;
      const lane = Math.round(sign.lane! * 100);
      x = Math.max(exact, (taken.get(lane) ?? -Infinity) + sign.wide / 2 + 4);
      taken.set(lane, x + sign.wide / 2);
    }
    const alone = sign.of !== undefined && sign.kind !== "date" && sign.kind !== "day";
    const inside = x > free.left - 24 && x < free.right + 12 && y > free.top - 60 && y < height;
    const visible = inside && !crossed && (!selected || alone) && scale > 0;
    sign.element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    sign.element.style.opacity = visible ? "1" : "0";
  }

  function addSign(sign: Sign) {
    const element = document.createElement("span");
    element.className = "stage-sign";
    element.dataset.kind = sign.kind;
    if (sign.id === "now") element.dataset.now = "";
    if (sign.estimated !== undefined) element.dataset.known = sign.estimated ? "estimated" : "given";
    const inner = document.createElement("span");
    inner.textContent = sign.text;
    if (sign.sub) {
      const sub = document.createElement("strong");
      sub.textContent = sign.sub;
      inner.append(sub);
    }
    element.append(inner);
    element.style.opacity = "0";
    layer.append(element);
    const placed = { ...sign, element };
    signs.push(placed);
    return placed;
  }
  function removeSigns(which: (sign: Placed) => boolean) {
    signs = signs.filter((s) => {
      if (!which(s)) return true;
      s.element.style.opacity = "0";
      setTimeout(() => s.element.remove(), seconds(200));
      return false;
    });
  }

  /** The state of the parcels on the day the time was moved to. */
  function updateDay() {
    if (!shown?.time) return;
    for (const item of shown.time.items) {
      const pose = poses.get(item.id);
      if (!pose) continue;
      const { tone, dull, over } = atDay(item, view.day);
      const state = `${tone}${dull}`;
      const sign = signs.find((s) => s.kind === "date" && s.of === item.id);
      if (sign && sign.element.dataset.state !== state) {
        sign.element.dataset.state = state;
        sign.element.dataset.tone = tone;
        sign.element.firstElementChild!.textContent = !over
          ? item.label
          : dull
            ? shown.time.overText
            : item.time!.later;
        sign.wide = undefined;
        to(pose, 0.35, { ...colourOf(tone), dull });
        if (over && !reduced) gsap.fromTo(pose, { lift: 0 }, { lift: 0.22, duration: 0.16, yoyo: true, repeat: 1, ease: "power2.out", onUpdate: wake }); // prettier-ignore
      }
    }
  }

  function setDay(day: number, smooth: number) {
    if (!shown?.time) return;
    const target = Math.min(shown.time.reach, Math.max(0, day));
    to(view, smooth, {
      day: target,
      ease: "power3.out",
      onUpdate: () => {
        const goal = goalOf();
        if (!selected && !gsap.isTweening(camera)) camera.x = goal.x;
        updateDay();
        handlers.onDay(Math.round(view.day));
        wake();
      },
    });
  }

  function goalOf(): Camera & { scale: number } {
    const pose = selected ? poses.get(selected) : null;
    if (pose && shown) {
      const { x, z } = pose.home;
      const extent: Extent = { x0: x - 1.6, x1: x + 1.6, z0: z - 1.15, z1: z + 1, top: 1.3 };
      return { ...frame("close", extent, free, width, height), y: pose.y, yaw: 0.32 };
    }
    return frame(shown!.look, shown!.arrangement.extent, free, width, height, view.day * DAY);
  }
  function moveCamera(time: number) {
    if (!shown) return;
    const { scale, ...goal } = goalOf();
    to(camera, time, { ...goal, ease: "power3.inOut" });
    to(view, time, { scale, swing: 0, ease: "power3.inOut", overwrite: false });
  }

  /** Sends the parcels to their places. New ones fall from above, those without a place go up and vanish. */
  function show(next: Show) {
    const calm = shown === null ? 0 : 1;
    const changed = shown?.look !== next.look || shown === null;
    shown = next;
    if (changed) gsap.killTweensOf(view, "day");
    if (!next.time) view.day = 0;
    else view.day = Math.min(view.day, next.time.reach);
    removeSigns(() => true);
    const places = new Map(next.arrangement.spots.map((s) => [s.id, s]));
    const { x0, x1 } = next.arrangement.extent;
    for (const [id, pose] of poses) {
      if (places.has(id)) continue;
      gsap.killTweensOf(pose);
      to(pose, 0.3, { lift: 0.8, size: 0, open: 0, ease: "power2.in", onComplete: () => void poses.delete(id) });
    }
    for (const spot of next.arrangement.spots) {
      const { id, x, y, z, w, h, d, turn, tone, dull } = spot;
      const delay = Math.min(0.4, Math.max(0, (x - x0) / (x1 - x0)) * 0.4);
      const place = { x, y, z, w, h, d, turn, dull, ...colourOf(tone) };
      const old = poses.get(id);
      if (old) {
        gsap.killTweensOf(old);
        old.home = { x, z };
        const far = Math.hypot(old.x - x, old.z - z, (old.y - y) * 2);
        to(old, 0.75, { ...place, size: 1, open: 0, delay: delay * 0.7, ease: "power3.inOut" });
        if (!reduced) {
          gsap
            .timeline({ delay: delay * 0.7, onUpdate: wake })
            .to(old, { lift: Math.min(1.3, 0.12 + far * 0.24), duration: 0.38, ease: "power2.out", overwrite: false })
            .to(old, { lift: 0, duration: 0.37, ease: "power2.in", overwrite: false })
            .to(old, { lift: 0.045, duration: 0.07, ease: "power1.out", overwrite: false })
            .to(old, { lift: 0, duration: 0.08, ease: "power1.in", overwrite: false });
        } else old.lift = 0;
        continue;
      }
      const pose: Pose = { id, ...place, open: 0, size: reduced ? 1 : 0, lift: reduced ? 0 : 3.4, tape: [0, 0, 0], label: labels.get(id) ?? 0, home: { x, z } }; // prettier-ignore
      poses.set(id, pose);
      if (!reduced) {
        pose.turn = turn + 0.5;
        const wait = delay + (first ? 0.1 : 0.25);
        to(pose, 0.2, { size: 1, delay: wait, ease: "none", overwrite: false });
        to(pose, 0.62, { turn, delay: wait, ease: "power2.out", overwrite: false });
        to(pose, 0.72, { lift: 0, delay: wait, ease: "bounce.out", overwrite: false });
      }
    }
    for (const sign of next.arrangement.signs) {
      const placed = addSign(sign);
      const spot = sign.of && places.get(sign.of);
      if (spot) placed.element.dataset.tone = spot.tone;
      placed.element.style.setProperty("--wait", `${seconds(0.5)}s`);
      setTimeout(() => placed.element.style.removeProperty("--wait"), 900);
    }
    view.floor = 0;
    to(view, 0.5, { floor: 1, delay: 0.25, ease: "none", overwrite: false });
    if (first) {
      // The first picture comes closer while the parcels land.
      Object.assign(camera, goalOf());
      view.scale = goalOf().scale;
      if (!reduced) camera.distance *= 1.22;
    }
    first = false;
    if (selected && !places.has(selected)) selected = null;
    moveCamera(calm ? 0.85 : 1.1);
    updateDay();
    if (selected) open(selected);
    wake();
  }

  function open(id: string) {
    const pose = poses.get(id);
    if (pose) to(pose, 0.9, { open: 1, lift: 0, delay: 0.3, ease: "power2.inOut", overwrite: false });
  }

  function select(id: string | null) {
    if (selected === id) return;
    const before = selected && poses.get(selected);
    if (before) to(before, 0.45, { open: 0, ease: "power2.inOut", overwrite: false });
    selected = id && poses.has(id) ? id : null;
    removeSigns((s) => s.kind === "more" && s.id === "name");
    if (selected) open(selected);
    moveCamera(0.85);
    wake();
  }

  function hover(id: string | null, text?: string) {
    if (hovered === id) return;
    const before = hovered && poses.get(hovered);
    if (before) to(before, 0.25, { lift: 0, ease: "power2.out", overwrite: false });
    removeSigns((s) => s.id === "name");
    hovered = id;
    const pose = id && poses.get(id);
    if (!pose || selected || gsap.isTweening(pose)) return;
    to(pose, 0.25, { lift: 0.14, ease: "power2.out", overwrite: false });
    if (text)
      addSign({
        id: "name",
        kind: "more",
        of: id,
        text,
        x: pose.home.x,
        y: pose.y + pose.h * 2 + 0.24,
        z: pose.home.z,
      });
    wake();
  }

  // Pointer. A short press picks, a longer way drags: the time on the time line, a small turn everywhere else.
  let grip: {
    id: number;
    x: number;
    y: number;
    day: number;
    moved: boolean;
    last: number;
    at: number;
    speed: number;
  } | null = null;
  const at = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const under = (e: PointerEvent) => {
    const { x, y } = at(e);
    const cam = { ...camera, yaw: camera.yaw + view.lean + view.swing, pitch: camera.pitch + view.tilt };
    const hit = parcelAt(cam, poses.values(), x, y, width, height, e.pointerType === "touch" ? 0.12 : 0.02);
    return hit && !hit.id.startsWith("rest-") ? hit.id : null;
  };
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    grip = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      day: view.day,
      moved: false,
      last: e.clientX,
      at: e.timeStamp,
      speed: 0,
    };
  };
  const move = (e: PointerEvent) => {
    if (!grip || grip.id !== e.pointerId) {
      if (e.pointerType === "touch") return;
      const id = under(e);
      canvas.style.cursor = id ? "pointer" : shown?.time && !selected ? "grab" : "default";
      if (id !== hovered) handlers.onHover(id);
      const { x, y } = at(e);
      if (!reduced)
        to(view, 0.8, {
          lean: (x / width - 0.5) * 0.07,
          tilt: (y / height - 0.5) * 0.035,
          ease: "power2.out",
          overwrite: false,
        });
      return;
    }
    const way = e.clientX - grip.x;
    if (!grip.moved) {
      if (Math.abs(way) < 6) return;
      grip.moved = true;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
      handlers.onHover(null);
      gsap.killTweensOf(view, "day,swing");
    }
    const time = Math.max(1, e.timeStamp - grip.at);
    grip.speed = grip.speed * 0.6 + ((e.clientX - grip.last) / time) * 0.4;
    [grip.last, grip.at] = [e.clientX, e.timeStamp];
    if (selected) return;
    if (shown?.time) setDay(grip.day + way / (view.scale * DAY), 0);
    else {
      view.swing = Math.max(-0.7, Math.min(0.7, way * 0.0035));
      wake();
    }
  };
  const up = (e: PointerEvent) => {
    if (!grip || grip.id !== e.pointerId) return;
    const { moved, speed, at: last } = grip;
    grip = null;
    canvas.style.cursor = "";
    if (!moved) {
      if (e.type === "pointerup") handlers.onPick(under(e));
      return;
    }
    if (selected) return;
    const glide = e.timeStamp - last > 80 ? 0 : (speed * 260) / (view.scale * DAY);
    if (shown?.time) setDay(Math.round(view.day + glide), 0.7);
    else to(view, 0.9, { swing: 0, ease: "elastic.out(1, 0.6)", overwrite: false });
  };
  const leave = () => {
    if (grip) return;
    handlers.onHover(null);
    to(view, 0.8, { lean: 0, tilt: 0, ease: "power2.out", overwrite: false });
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", leave);

  // Draws when something changed, and less finely when the device cannot keep up.
  let [slow, before] = [0, 0];
  const tick = (time: number) => {
    if (!waiting || stopped) {
      before = 0;
      return;
    }
    waiting = false;
    const took = before ? time - before : 0;
    before = time;
    slow = took > 0.03 && took < 0.5 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 14 && sharpness > 1) {
      sharpness = Math.max(1, sharpness - 0.5);
      slow = 0;
      size();
    }
    draw();
  };
  gsap.ticker.add(tick);
  function size() {
    canvas.width = Math.round(width * sharpness);
    canvas.height = Math.round(height * sharpness);
  }

  return {
    show,
    select,
    hover,
    /** Moves the time ahead, for the slider and the button "Today". */
    day: (day: number, smooth = true) => setDay(day, smooth ? 0.7 : 0.18),
    resize(nextWidth: number, nextHeight: number, nextFree: Free) {
      // Only the text around the scene has become longer or shorter: the camera glides to its new place.
      if (nextWidth === width && nextHeight === height) {
        if (JSON.stringify(nextFree) === JSON.stringify(free)) return;
        free = nextFree;
        return moveCamera(0.7);
      }
      [width, height, free] = [Math.max(1, nextWidth), Math.max(1, nextHeight), nextFree];
      size();
      if (shown) {
        gsap.killTweensOf(camera);
        const { scale, ...goal } = goalOf();
        Object.assign(camera, goal);
        view.scale = scale;
      }
      wake();
    },
    /** Light or dark was switched. */
    repaint() {
      colours = readColours();
      if (shown)
        for (const { id, tone } of shown.arrangement.spots) {
          const pose = poses.get(id);
          if (pose) Object.assign(pose, colourOf(tone));
        }
      wake();
    },
    /** The labels on the parcels. Only as many as fit on one sheet carry a name, the others only bars. */
    print(list: Label[]) {
      const sheet = printLabels(list, layer);
      list.slice(0, LABEL_COLUMNS * LABEL_ROWS - 1).forEach((l, i) => labels.set(l.id, i + 1));
      for (const pose of poses.values()) pose.label = labels.get(pose.id) ?? 0;
      painter.print(sheet);
      wake();
    },
    destroy() {
      stopped = true;
      gsap.ticker.remove(tick);
      gsap.killTweensOf([camera, view, ...poses.values()]);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("pointerleave", leave);
      layer.replaceChildren();
      painter.stop();
    },
  };
}

function printLabels(list: Label[], from: HTMLElement) {
  const [w, h] = [512, 320];
  const sheet = document.createElement("canvas");
  sheet.width = w * LABEL_COLUMNS;
  sheet.height = h * LABEL_ROWS;
  const pen = sheet.getContext("2d")!;
  const style = getComputedStyle(from);
  const [paper, print] = ["--parcel-paper", "--parcel-print"].map((name) => style.getPropertyValue(name));
  pen.fillStyle = paper!;
  pen.fillRect(0, 0, sheet.width, sheet.height);
  pen.fillStyle = print!;
  const fit = (text: string, width: number) => {
    let cut = text;
    while (cut.length > 1 && pen.measureText(cut).width > width) cut = cut.slice(0, -2).trimEnd() + "…";
    return cut;
  };
  [{ id: "", shop: "", title: "" }, ...list].slice(0, LABEL_COLUMNS * LABEL_ROWS).forEach(({ id, shop, title }, i) => {
    const [x, y] = [(i % LABEL_COLUMNS) * w, Math.floor(i / LABEL_COLUMNS) * h];
    pen.font = `600 66px ${style.fontFamily}`;
    pen.fillText(fit(shop, w - 72), x + 36, y + 88);
    pen.font = `500 38px ${style.fontFamily}`;
    pen.globalAlpha = 0.72;
    pen.fillText(fit(title, w - 72), x + 36, y + 146);
    pen.globalAlpha = 1;
    // Bars for the eye only. They stand for no number.
    let seed = 3;
    for (const c of id) seed = (seed * 31 + c.charCodeAt(0)) % 65521;
    for (let at = 36; at < w - 40;) {
      seed = (seed * 75 + 74) % 65537;
      const bar = 3 + (seed % 4) * 3;
      pen.fillRect(x + at, y + 190, bar, 92);
      at += bar + 4 + ((seed >> 4) % 3) * 4;
    }
  });
  return sheet;
}
