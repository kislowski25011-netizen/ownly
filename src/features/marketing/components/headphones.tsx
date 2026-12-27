"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLenis } from "lenis/react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import styles from "./headphones.module.css";
import { createHeadphones, type Pose } from "./headphones-painter";
import { wrap } from "./parts";

gsap.registerPlugin(ScrollTrigger);

export type Step = { word: string; text: string; value: string; note: string };

const FULL_TURN = Math.PI * 2;
/** How the headphones lie for each word: folded for the way back, worn while waiting, from behind, in parts. */
const POSES: Omit<Pose, "x" | "y">[] = [
  { yaw: 0.42, pitch: 0.12, roll: -0.06, worn: 0, apart: 0, size: 0.68 },
  { yaw: -0.55 + FULL_TURN / 2, pitch: 0.16, roll: 0.05, worn: 1, apart: 0, size: 0.68 },
  { yaw: 1.2 + FULL_TURN / 2, pitch: 0.24, roll: -0.08, worn: 0.7, apart: 0, size: 0.68 },
  { yaw: 0.52 + FULL_TURN, pitch: 0.14, roll: 0, worn: 1, apart: 1, size: 0.57 },
];
/** Share of each step in which nothing turns, so there is time to read. */
const REST = 0.45;

/** The pose on the way through the steps, from 0 to the last one. */
function poseAt(place: number): Omit<Pose, "x" | "y"> {
  const from = Math.min(Math.floor(place), POSES.length - 2);
  const part = gsap.utils.clamp(0, 1, (place - from - REST / 2) / (1 - REST));
  const eased = part * part * (3 - 2 * part);
  return gsap.utils.interpolate(POSES[from]!, POSES[from + 1]!, eased) as Omit<Pose, "x" | "y">;
}

/**
 * What one buys along with a thing. The page holds still, the thing itself turns, folds and comes apart.
 * It can be turned by hand as well. Without scripts or with reduced motion the four stand there as a list.
 */
export function Headphones({
  steps,
  title,
  hint,
  label,
}: {
  steps: Step[];
  title: string;
  hint: string;
  label: string;
}) {
  const track = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const trigger = useRef<ScrollTrigger>(null);
  const lenis = useLenis();

  useEffect(() => {
    const section = track.current!;
    const picture = canvas.current!;
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference) and (min-height: 34rem)", () => {
      const rows = gsap.utils.toArray<HTMLElement>("[data-step]", section);
      const buttons = gsap.utils.toArray<HTMLElement>("[data-go]", section);
      const place = { now: 0, aim: 0 };
      const hand = { yaw: 0, pitch: 0, speed: 0, held: false };
      const lean = { x: 0, y: 0, aimX: 0, aimY: 0 };
      let painter: Awaited<ReturnType<typeof createHeadphones>> = null;
      let visible = false;
      let asked = false;
      let gone = false;
      let changed = true;
      let current = 0;

      function show(next: number) {
        if (next === current) return;
        current = next;
        rows.forEach((row, i) => (row.dataset.step = i === next ? "now" : i < next ? "before" : "after"));
        buttons.forEach((button, i) => button.setAttribute("aria-current", i === next ? "step" : "false"));
      }

      function resize() {
        const density = Math.min(devicePixelRatio, 2);
        picture.width = Math.round(picture.clientWidth * density);
        picture.height = Math.round(picture.clientHeight * density);
        changed = true;
      }

      function frame(_: number, passed: number) {
        if (!visible || !painter) return;
        const ease = (rate: number) => 1 - Math.exp((-passed / 1000) * rate);
        const before = [place.now, hand.yaw, hand.pitch, lean.x, lean.y];
        place.now += (place.aim - place.now) * ease(9);
        lean.x += (lean.aimX - lean.x) * ease(5);
        lean.y += (lean.aimY - lean.y) * ease(5);
        if (!hand.held) {
          hand.yaw += hand.speed * passed;
          hand.speed *= Math.exp(-passed / 420);
          // Back to the nearest full turn, once the push has faded.
          const home = Math.round(hand.yaw / FULL_TURN) * FULL_TURN;
          if (Math.abs(hand.speed) < 0.0016) hand.yaw += (home - hand.yaw) * ease(2.2);
          hand.pitch -= hand.pitch * ease(2.2);
        }
        const after = [place.now, hand.yaw, hand.pitch, lean.x, lean.y];
        if (!changed && !after.some((value, i) => Math.abs(value - before[i]!) > 0.00004)) return;
        changed = false;
        const pose = poseAt(place.now);
        const narrow = picture.width < picture.height;
        const { clientWidth: width, clientHeight: height } = picture;
        // On phones they fit between the word and the text below.
        const top = height * 0.29;
        const room = width < 768 ? height - 285 - top : height;
        painter.draw({
          ...pose,
          yaw: pose.yaw + hand.yaw + lean.x * 0.28,
          pitch: pose.pitch + hand.pitch + lean.y * 0.16,
          size: Math.min(narrow ? pose.size * (1 - 0.1 * pose.apart) : pose.size, room / Math.min(width, height)),
          x: 0,
          y: width < 768 ? 0.5 - (top + room / 2) / height : narrow ? 0.04 : 0.035 * pose.apart - 0.01,
        });
      }

      trigger.current = ScrollTrigger.create({
        trigger: section,
        start: "top top",
        end: "bottom bottom",
        onUpdate({ progress }) {
          place.aim = progress * (rows.length - 1);
          show(Math.round(place.aim));
        },
      });
      place.now = place.aim = trigger.current.progress * (rows.length - 1);

      // The model is fetched one screen before it is needed and drawn only while it can be seen.
      const near = new IntersectionObserver(
        ([entry]) => {
          visible = entry!.isIntersecting;
          changed = true;
          if (!visible || asked) return;
          asked = true;
          createHeadphones(picture, "/film/2/headphones.bin")
            .then((made) => {
              if (gone) return made?.stop();
              painter = made;
              resize();
              if (made) section.dataset.model = "";
            })
            .catch(() => undefined);
        },
        { rootMargin: "100% 0px" },
      );
      near.observe(section);
      const size = new ResizeObserver(resize);
      size.observe(picture);
      gsap.ticker.add(frame);

      const quiet = new AbortController();
      const on = { signal: quiet.signal };
      let last = { x: 0, y: 0, time: 0 };
      picture.addEventListener(
        "pointerdown",
        (event) => {
          if (event.button) return;
          hand.held = true;
          hand.speed = 0;
          last = { x: event.clientX, y: event.clientY, time: event.timeStamp };
          picture.setPointerCapture(event.pointerId);
        },
        on,
      );
      picture.addEventListener(
        "pointermove",
        (event) => {
          if (!hand.held) return;
          const turned = (event.clientX - last.x) * 0.0075;
          hand.yaw += turned;
          hand.pitch = gsap.utils.clamp(-0.7, 0.9, hand.pitch + (event.clientY - last.y) * 0.004);
          const passed = Math.max(event.timeStamp - last.time, 1);
          hand.speed = gsap.utils.clamp(-0.02, 0.02, hand.speed * 0.6 + (turned / passed) * 0.4);
          last = { x: event.clientX, y: event.clientY, time: event.timeStamp };
        },
        on,
      );
      for (const end of ["pointerup", "pointercancel"] as const)
        picture.addEventListener(end, () => (hand.held = false), on);
      section.addEventListener(
        "pointermove",
        (event) => {
          if (event.pointerType !== "mouse") return;
          lean.aimX = event.clientX / innerWidth - 0.5;
          lean.aimY = event.clientY / innerHeight - 0.5;
        },
        on,
      );

      return () => {
        gone = true;
        gsap.ticker.remove(frame);
        near.disconnect();
        size.disconnect();
        quiet.abort();
        painter?.stop();
        trigger.current = null;
      };
    });
    return () => media.revert();
  }, []);

  function go(index: number) {
    const way = trigger.current;
    if (way) lenis?.scrollTo(way.start + ((way.end - way.start) * index) / (steps.length - 1), { duration: 1.1 });
  }

  return (
    <section ref={track} className={styles.track}>
      <div className={styles.pin}>
        <h2
          className={cn(
            wrap,
            styles.title,
            "text-[1.625rem] leading-[1.1] font-semibold tracking-[-0.03em] text-balance sm:text-[2.25rem]",
          )}
        >
          {title}
        </h2>
        <canvas ref={canvas} aria-hidden className={styles.canvas} />
        <dl className={cn(wrap, styles.steps)}>
          {steps.map(({ word, text, value, note }, i) => (
            <div key={word} data-step={i ? "after" : "now"} className={styles.step}>
              <dt className={cn(styles.word, "font-semibold tracking-[-0.055em]")}>
                <span className="sr-only">{word}</span>
                <span aria-hidden className={styles.letters}>
                  {[...word].map((letter, j) => (
                    <span key={j} style={{ "--i": j } as React.CSSProperties}>
                      {letter}
                    </span>
                  ))}
                </span>
              </dt>
              <dd className={styles.fact}>
                <span className="block text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">{value}</span>
                <span className={cn(styles.note, "mt-1 block text-sm")}>{note}</span>
                <span className="mt-3 block max-w-[21rem] text-lg leading-snug">{text}</span>
              </dd>
            </div>
          ))}
        </dl>
        <div className={cn(wrap, styles.tools)}>
          <p className={cn(styles.hint, "text-sm")}>{hint}</p>
          <nav aria-label={label} className={styles.choice}>
            {steps.map(({ word }, i) => (
              <button key={word} type="button" data-go aria-current={i ? "false" : "step"} onClick={() => go(i)}>
                {word}
              </button>
            ))}
          </nav>
        </div>
      </div>
    </section>
  );
}
