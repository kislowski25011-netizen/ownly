"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLenis } from "lenis/react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { createBook, PAGE_HEIGHT, type Page, type Pose } from "./book-painter";
import styles from "./book.module.css";
import { wrap } from "./parts";

gsap.registerPlugin(ScrollTrigger);

export type Step = { word: string; text: string; value: string; note: string };

const FULL_TURN = Math.PI * 2;
type View = Pick<Pose, "spin" | "tilt">;
/** How the book lies when it is closed and at each double page. */
const VIEWS: View[] = [
  { spin: -0.34, tilt: 0.62 },
  { spin: 0.05, tilt: 0.56 },
  { spin: -0.07, tilt: 0.66 },
  { spin: 0.08, tilt: 0.6 },
  { spin: -0.04, tilt: 0.52 },
];
/** Share of each step in which nothing turns, so there is time to read. */
const REST = 0.36;

/** From the scroll position to the place in the book: it rests at every double page. */
function restAt(way: number, last: number) {
  const from = Math.min(Math.floor(way), last - 1);
  const part = gsap.utils.clamp(0, 1, (way - from - REST / 2) / (1 - REST));
  return from + part;
}

/** Everything printed in the book is set in the page's own typeface, with the page's own texts. */
function print(family: string, title: string, steps: Step[]) {
  const width = 1200;
  const height = Math.round(width * PAGE_HEIGHT);
  const page = (paint: (pen: CanvasRenderingContext2D) => void, ground = "#fbfaf7"): Page => {
    const sheet = document.createElement("canvas");
    sheet.width = width;
    sheet.height = height;
    const pen = sheet.getContext("2d")!;
    pen.fillStyle = ground;
    pen.fillRect(0, 0, width, height);
    pen.textBaseline = "alphabetic";
    paint(pen);
    return sheet;
  };
  const set = (pen: CanvasRenderingContext2D, weight: number, size: number, tight = -0.04) => {
    pen.font = `${weight} ${size}px ${family}`;
    pen.letterSpacing = `${size * tight}px`;
  };
  /** The largest size at which the text fits the width, up to a limit. */
  const fit = (pen: CanvasRenderingContext2D, text: string, room: number, most: number) => {
    set(pen, 600, 100);
    const size = Math.min(most, (room / pen.measureText(text).width) * 100);
    set(pen, 600, size);
    return size;
  };
  const ink = "#0f1a30";
  const quiet = "#5b667c";
  const [outer, inner] = [96, 130];
  const spreads = steps.map(({ word, value, note }, i): [Page, Page] => [
    page((pen) => {
      pen.fillStyle = ink;
      const size = fit(pen, word, width - outer - inner, 330);
      pen.fillText(word, outer - size * 0.05, height * 0.5);
      pen.fillStyle = quiet;
      set(pen, 500, 44, 0);
      pen.fillText(String(i * 2 + 2), outer, height - 92);
    }),
    page((pen) => {
      pen.fillStyle = "#0a7350";
      const size = fit(pen, value, width - outer - inner, 260);
      pen.fillText(value, inner - size * 0.05, height * 0.5);
      pen.fillStyle = quiet;
      set(pen, 500, 48, 0);
      pen.fillText(note, inner, height * 0.5 + 100);
      set(pen, 500, 44, 0);
      pen.textAlign = "right";
      pen.fillText(String(i * 2 + 3), width - outer, height - 92);
    }),
  ]);
  const cover = page((pen) => {
    pen.fillStyle = "#fff";
    const lines: string[] = [];
    set(pen, 600, 150);
    for (const word of title.split(" ")) {
      const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && pen.measureText(longer).width <= width - 260) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    const widest = Math.max(...lines.map((line) => pen.measureText(line).width));
    const size = Math.min(150, (150 * (width - 260)) / widest);
    set(pen, 600, size);
    lines.forEach((line, i) => pen.fillText(line, 150, 250 + i * size * 1.02));
    set(pen, 600, 56, -0.02);
    pen.fillText("OWNLY AI", 150, height - 130);
  }, "#000");
  return { cover, spreads, blank: page(() => undefined) };
}

/**
 * What one buys along with a thing, told by a real book. The page holds still while its cover opens and its pages turn.
 * A click turns a page as well, and it can be turned by hand. Without scripts or with reduced motion there is a list.
 */
export function Book({ steps, title, hint, label }: { steps: Step[]; title: string; hint: string; label: string }) {
  const track = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const trigger = useRef<ScrollTrigger>(null);
  const turnTo = useRef<(index: number) => void>(undefined);
  const lenis = useLenis();

  useEffect(() => {
    turnTo.current = (index) => {
      const way = trigger.current;
      if (way) lenis?.scrollTo(way.start + ((way.end - way.start) * (index + 1)) / steps.length, { duration: 1.3 });
    };
  }, [lenis, steps.length]);

  useEffect(() => {
    const section = track.current!;
    const picture = canvas.current!;
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference) and (min-height: 34rem)", () => {
      const rows = gsap.utils.toArray<HTMLElement>("[data-step]", section);
      const buttons = gsap.utils.toArray<HTMLElement>("[data-go]", section);
      const last = rows.length;
      // The way goes from 0, the closed book, to the last double page.
      const place = { now: 0, aim: 0 };
      const hand = { spin: 0, tilt: 0, speed: 0, held: false };
      const lean = { x: 0, y: 0, aimX: 0, aimY: 0, lift: 0, aimLift: 0 };
      let painter: ReturnType<typeof createBook> = null;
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
        const state = () => [place.now, hand.spin, hand.tilt, lean.x, lean.y, lean.lift];
        const before = state();
        place.now += (place.aim - place.now) * ease(9);
        lean.x += (lean.aimX - lean.x) * ease(5);
        lean.y += (lean.aimY - lean.y) * ease(5);
        lean.lift += (lean.aimLift - lean.lift) * ease(7);
        if (!hand.held) {
          hand.spin += hand.speed * passed;
          hand.speed *= Math.exp(-passed / 420);
          // Back to the nearest full turn, once the push has faded.
          const home = Math.round(hand.spin / FULL_TURN) * FULL_TURN;
          if (Math.abs(hand.speed) < 0.0016) hand.spin += (home - hand.spin) * ease(2.2);
          hand.tilt -= hand.tilt * ease(2.2);
        }
        if (!changed && !state().some((value, i) => Math.abs(value - before[i]!) > 0.00004)) return;
        changed = false;
        const at = restAt(place.now, last);
        const from = Math.min(Math.floor(at), last - 1);
        const part = at - from;
        const view = gsap.utils.interpolate(VIEWS[from]!, VIEWS[from + 1]!, part * part * (3 - 2 * part)) as View;
        const { clientWidth: width, clientHeight: height } = picture;
        const phone = width < 768;
        // The open book is about 0.6 as high as it is wide, and pages rise above it. Title and text stay free.
        const room = phone ? height - 400 : height - 330;
        const most = phone ? 0.9 : width < 1100 ? 0.74 : Math.min(0.56, 900 / width);
        // Cover and pages swing high while they turn. The book steps back for that moment, so the title stays free.
        const back = 1 - (from ? 0.16 : 0.32) * Math.sin(Math.PI * part);
        const size = Math.min(most, room / (phone ? 0.66 : 0.78) / width) * back;
        painter.draw({
          place: at - 1,
          lift: part < 0.001 && at > 0.5 && at < last ? lean.lift : 0,
          spin: view.spin + hand.spin - lean.x * 0.12,
          tilt: gsap.utils.clamp(0.05, 1.2, view.tilt + hand.tilt + lean.y * 0.14),
          size,
          x: 0,
          y: phone ? 0.5 - (150 + room / 2) / height : -0.015,
        });
      }

      trigger.current = ScrollTrigger.create({
        trigger: section,
        start: "top top",
        end: "bottom bottom",
        onUpdate({ progress }) {
          place.aim = progress * last;
          show(Math.round(place.aim) - 1);
        },
      });
      place.now = place.aim = trigger.current.progress * last;
      show(Math.round(place.aim) - 1);

      // It is made one screen before it is needed and drawn only while it can be seen.
      const near = new IntersectionObserver(
        ([entry]) => {
          visible = entry!.isIntersecting;
          changed = true;
          if (!visible || asked) return;
          asked = true;
          const family = getComputedStyle(document.body).fontFamily;
          void Promise.all([document.fonts.load(`600 100px ${family}`), document.fonts.load(`500 40px ${family}`)])
            .catch(() => undefined)
            .then(() => {
              if (gone) return;
              const { cover, spreads, blank } = print(family, title, steps);
              painter = createBook(picture, cover, spreads, blank);
              resize();
              if (painter) section.dataset.model = "";
            });
        },
        { rootMargin: "100% 0px" },
      );
      near.observe(section);
      const size = new ResizeObserver(resize);
      size.observe(picture);
      gsap.ticker.add(frame);

      const quiet = new AbortController();
      const on = { signal: quiet.signal };
      let grip = { x: 0, y: 0, time: 0 };
      let moved = 0;
      picture.addEventListener(
        "pointerdown",
        (event) => {
          if (event.button) return;
          hand.held = true;
          hand.speed = 0;
          moved = 0;
          grip = { x: event.clientX, y: event.clientY, time: event.timeStamp };
          picture.setPointerCapture(event.pointerId);
        },
        on,
      );
      picture.addEventListener(
        "pointermove",
        (event) => {
          if (!hand.held) return;
          const [x, y] = [event.clientX - grip.x, event.clientY - grip.y];
          moved += Math.abs(x) + Math.abs(y);
          const turned = x * 0.005;
          hand.spin += turned;
          hand.tilt = gsap.utils.clamp(-0.5, 0.5, hand.tilt - y * 0.003);
          const passed = Math.max(event.timeStamp - grip.time, 1);
          hand.speed = gsap.utils.clamp(-0.014, 0.014, hand.speed * 0.6 + (turned / passed) * 0.4);
          grip = { x: event.clientX, y: event.clientY, time: event.timeStamp };
        },
        on,
      );
      picture.addEventListener("pointercancel", () => (hand.held = false), on);
      picture.addEventListener(
        "pointerup",
        (event) => {
          if (!hand.held) return;
          hand.held = false;
          if (moved > 6) return;
          // A click on the right page goes on, one on the left page goes back.
          const next = Math.round(place.aim) - 1 + (current < 0 || event.clientX > innerWidth / 2 ? 1 : -1);
          if (next >= 0 && next < rows.length) turnTo.current?.(next);
        },
        on,
      );
      section.addEventListener(
        "pointermove",
        (event) => {
          if (event.pointerType !== "mouse") return;
          lean.aimX = event.clientX / innerWidth - 0.5;
          lean.aimY = event.clientY / innerHeight - 0.5;
          // The page lifts a little when the pointer comes close to its corner.
          const over = event.target === picture && !hand.held;
          lean.aimLift = over ? gsap.utils.clamp(0, 1, (lean.aimX - 0.04) * 6) : 0;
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
        delete section.dataset.model;
        trigger.current = null;
      };
    });
    return () => media.revert();
  }, [steps, title]);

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
              <dt className={cn(styles.word, "text-2xl font-semibold tracking-[-0.02em] sm:text-3xl")}>{word}</dt>
              <dd className={styles.fact}>
                <span className={styles.printed}>
                  <span className="block text-xl font-semibold">{value}</span>
                  <span className={cn(styles.note, "mt-1 mb-3 block text-sm")}>{note}</span>
                </span>
                <span className="block max-w-[21rem] text-lg leading-snug">{text}</span>
              </dd>
            </div>
          ))}
        </dl>
        <div className={cn(wrap, styles.tools)}>
          <p className={cn(styles.hint, "text-sm")}>{hint}</p>
          <nav aria-label={label} className={styles.choice}>
            {steps.map(({ word }, i) => (
              <button
                key={word}
                type="button"
                data-go
                aria-current={i ? "false" : "step"}
                onClick={() => turnTo.current?.(i)}
              >
                {word}
              </button>
            ))}
          </nav>
        </div>
      </div>
    </section>
  );
}
