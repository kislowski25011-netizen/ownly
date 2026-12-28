"use client";

/* eslint-disable @next/next/no-img-element -- Parts of one drawing that have to fit to the pixel. */

import { useEffect, useImperativeHandle, useRef, type CSSProperties, type Ref } from "react";
import { cn } from "@/lib/utils";
import { CHASE, drive, isStill, lookFrom, pulled, release, standing, STREET, TOWN } from "../motion";
import type { Place } from "../places";
import styles from "./street.module.css";

const TILES = [0, 27, 54, 81];
const LOOKS = ["day", "evening"] as const;
/** What the picture shows beyond the van when it stands: a little more of what lies ahead. */
const AHEAD = 2.6;
const WHEEL = 0.42;

/** The side door, seen from the middle of the van. */
const HATCH = { x: -0.12, up: 0.12 };

export type StreetHandle = { aim: (x: number) => void };

type Props = {
  /** Where the van belongs. */
  stop: number;
  /** Another key is another journey: the van starts again further back. */
  trip?: string;
  /** Where a journey begins. */
  from?: number;
  /** The side door stands open while the van waits here. */
  open?: boolean;
  /** Where the parcel lies once the van has arrived. */
  parcel?: Place | null;
  /** Something is wrong: the indicators flash a few times. */
  warn?: boolean;
  /** Follows `aim` at once, for a page that scrolls. */
  chase?: boolean;
  /** Can be pulled back by hand and let go. */
  toy?: boolean;
  className?: string;
  /** Hears where the van is, on every picture while it moves. */
  onDrive?: (x: number) => void;
  ref?: Ref<StreetHandle>;
};

/**
 * Our own small street with a van that drives. All of it is decoration: what it shows also stands beside it in words.
 * Without scripts and with reduced motion the van simply stands at its stop.
 */
export function Street({ stop, trip = "", from, open, parcel, warn, chase, toy, className, onDrive, ref }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const goal = useRef(stop);
  const wake = useRef<(event: { trip?: boolean; from?: number }) => void>(undefined);
  const tell = useRef(onDrive);
  const known = useRef({ trip: null as string | null, stop });

  useImperativeHandle(ref, () => ({
    aim(x) {
      goal.current = x;
      wake.current?.({});
    },
  }));

  useEffect(() => {
    tell.current = onDrive;
  }, [onDrive]);

  useEffect(() => {
    const box = stage.current!;
    const scene = box.firstElementChild as HTMLElement;
    const quiet = matchMedia("(prefers-reduced-motion: reduce)");
    const part = (name: string) => box.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
    const [track, far, van, body] = ["track", "far", "van", "body"].map(part);
    const wheels = [...box.querySelectorAll<HTMLElement>("[data-wheel]")];
    let metre = 40;
    let wide = 30;
    // On a narrow window the van stands closer to the middle, so that all of it can be seen.
    const ahead = () => Math.min(AHEAD, wide * 0.09);
    let motion = standing(goal.current);
    let camera = motion.x + ahead();
    let hop = 0;
    let hopSpeed = 0;
    let look = 0;
    let hand: null | { on: "van" | "street"; start: number; now: number; moved: number } = null;
    let springing = false;
    let frame = 0;
    let last = 0;
    let visible = true;

    const paint = () => {
      const left = lookFrom(camera + look, wide);
      track!.style.transform = `translate3d(${-left * metre}px,0,0)`;
      far!.style.transform = `translate3d(${-left * metre * 0.45}px,0,0)`;
      van!.style.transform = `translate3d(${motion.x * metre}px,0,0)`;
      body!.style.transform = `translateY(${-hop * metre}px) rotate(${motion.lean}deg)`;
      for (const wheel of wheels) wheel.style.transform = `rotate(${(motion.x / WHEEL) * (180 / Math.PI)}deg)`;
      tell.current?.(motion.x);
    };
    const measure = () => {
      metre = scene.clientHeight / (STREET.high - STREET.low);
      wide = scene.clientWidth / metre;
      paint();
    };
    const arrive = () => {
      if (box.dataset.van === "there") return;
      box.dataset.van = "there";
    };
    const step = (now: number) => {
      const passed = Math.min((now - last) / 1000, 0.05);
      last = now;
      const parts = Math.max(1, Math.round(passed / 0.008));
      for (let i = 0; i < parts; i++) {
        const small = passed / parts;
        if (hand?.on === "van") {
          const x = goal.current + pulled((hand.now - hand.start) / metre);
          motion = { ...motion, speed: small ? (x - motion.x) / small : 0, x, lean: motion.lean * 0.9, swing: 0 };
        } else if (springing) {
          motion = release(motion, goal.current, small);
          if (Math.abs(motion.speed) < 0.4 && Math.abs(goal.current - motion.x) < 0.05) springing = false;
        } else motion = drive(motion, goal.current, small, chase ? CHASE : TOWN);
        // The road is not quite even, and a tap makes the body jump.
        hopSpeed += (-hop * 260 - hopSpeed * 9) * small;
        hop += hopSpeed * small;
        const wanted = motion.x + ahead() + Math.min(5, Math.max(-5, motion.speed * 0.32));
        camera += ((hand?.on === "van" ? camera : wanted) - camera) * (1 - Math.exp(-small * (chase ? 9 : 3.4)));
        if (!hand) look *= Math.exp(-small * 2.4);
      }
      const rolling = Math.abs(motion.speed) > 3;
      if (rolling) hopSpeed += Math.sin(now * 0.021) * 0.012 * Math.min(1, Math.abs(motion.speed) / 12);
      if (Math.abs(motion.speed) > 0.6) box.dataset.van = "drives";
      else if (Math.abs(goal.current - motion.x) < 0.25) arrive();
      paint();
      const rests =
        !hand && !springing && isStill(motion, goal.current) && Math.abs(hop) < 0.0005 && Math.abs(hopSpeed) < 0.005 &&
        Math.abs(look) < 0.01 && Math.abs(camera - goal.current - ahead()) < 0.01; // prettier-ignore
      frame = rests || !visible ? 0 : requestAnimationFrame(step);
    };
    const run = () => {
      if (quiet.matches) {
        motion = standing(goal.current);
        camera = motion.x + ahead();
        paint();
        return arrive();
      }
      if (frame || !visible) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    };
    wake.current = ({ trip: fresh, from: start }) => {
      springing = false;
      if (fresh && !quiet.matches) {
        motion = standing(start ?? goal.current - 24);
        camera = motion.x + ahead() + 3;
        look = 0;
        box.dataset.van = "drives";
        box.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: 420, easing: "ease-out" });
      }
      run();
    };

    const size = new ResizeObserver(measure);
    size.observe(box);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry!.isIntersecting;
      if (visible) run();
    });
    seen.observe(box);
    measure();

    const ends = new AbortController();
    const on = { signal: ends.signal };
    if (toy) {
      box.addEventListener(
        "pointerdown",
        (event) => {
          if (event.button || quiet.matches) return;
          const onVan = !!(event.target as Element).closest("[data-part=van]");
          hand = { on: onVan ? "van" : "street", start: event.clientX, now: event.clientX, moved: 0 };
          if (onVan) hand.start -= (motion.x - goal.current) * metre;
          box.setPointerCapture(event.pointerId);
          box.dataset.hand = hand.on;
          run();
        },
        on,
      );
      box.addEventListener(
        "pointermove",
        (event) => {
          if (!hand) return;
          hand.moved += Math.abs(event.clientX - hand.now);
          if (hand.on === "street") look -= (event.clientX - hand.now) / metre;
          hand.now = event.clientX;
        },
        on,
      );
      const letGo = () => {
        if (!hand) return;
        if (hand.on === "van") {
          if (hand.moved < 5) {
            // A tap: it jumps and flashes its lights.
            hopSpeed += 1.5;
            box.dataset.flash = "";
            setTimeout(() => delete box.dataset.flash, 520);
          } else springing = true;
        }
        hand = null;
        delete box.dataset.hand;
      };
      box.addEventListener("pointerup", letGo, on);
      box.addEventListener("pointercancel", letGo, on);
    }
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      seen.disconnect();
      ends.abort();
      wake.current = undefined;
    };
  }, [chase, toy]);

  useEffect(() => {
    if (chase) return;
    const fresh = known.current.trip !== trip;
    if (!fresh && known.current.stop === stop) return;
    known.current = { trip, stop };
    goal.current = stop;
    wake.current?.({ trip: fresh, from });
  }, [trip, stop, from, chase]);

  const flight = parcel && { "--dx": parcel.x - stop - HATCH.x, "--dy": parcel.up - HATCH.up };
  return (
    <div
      ref={stage}
      aria-hidden
      data-van="waits"
      data-toy={toy || undefined}
      data-door={open || parcel ? "open" : undefined}
      data-warn={warn || undefined}
      className={cn(styles.stage, className)}
      style={{ "--at": stop } as CSSProperties}
    >
      <div className={styles.scene}>
        <div data-part="far" className={styles.far}>
          {LOOKS.map((look) => (
            <img
              key={look}
              src={`/street/1/${look}/far.webp`}
              alt=""
              loading="lazy"
              draggable={false}
              data-look={look}
            />
          ))}
        </div>
        <div data-part="track" className={styles.track}>
          {LOOKS.map((look) =>
            TILES.map((x) => (
              <img
                key={look + x}
                src={`/street/1/${look}/${x}.webp`}
                alt=""
                loading="lazy"
                decoding="async"
                draggable={false}
                data-look={look}
                className={styles.tile}
                style={{ "--x": x } as CSSProperties}
              />
            )),
          )}
          <div data-part="van" className={styles.van} style={{ "--x": stop } as CSSProperties}>
            <div className={styles.car}>
              <Sprite name="shadow" className={styles.whole} />
              <div data-part="body" className={styles.body}>
                <Sprite name="body" className={styles.whole} />
                <Sprite name="door" className={cn(styles.whole, styles.door)} />
                <span className={styles.beam} />
                <span className={styles.blink} />
                <span className={cn(styles.blink, styles.blinkBack)} />
              </div>
              {["back", "front"].map((side) => (
                <span key={side} data-wheel className={cn(styles.wheel, styles[side])}>
                  <Sprite name="wheel" />
                </span>
              ))}
            </div>
          </div>
          {parcel && (
            <div
              key={`${trip}${parcel.x}`}
              className={styles.drop}
              style={{ "--x": stop + HATCH.x, ...flight } as CSSProperties}
            >
              <span className={styles.across}>
                <span className={styles.upward}>
                  <Sprite name="parcel" />
                </span>
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const Sprite = ({ name, className }: { name: string; className?: string }) =>
  LOOKS.map((look) => (
    <img
      key={look}
      src={`/street/1/${look}/${name}.webp`}
      alt=""
      loading="lazy"
      draggable={false}
      data-look={look}
      className={className}
    />
  ));
