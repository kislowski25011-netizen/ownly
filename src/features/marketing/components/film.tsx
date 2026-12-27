"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { FileText, HandCoins, ShieldCheck, Undo2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/client";
import type { PlainMessage } from "@/i18n/translate";
import { cn } from "@/lib/utils";
import { createPainter, type Cut } from "./film-painter";
import styles from "./film.module.css";

gsap.registerPlugin(ScrollTrigger);

/** Rendered for this page, see docs/design/film.md. The folder's number changes with the pictures, so they can be kept for good. */
const FOLDER = "/film/3";
/** The camera's way has `last` steps, a picture was taken at each of `at`, more of them while the flaps move. */
const taken = (last: number, at: number[]) => at.map((step) => step / last);
/** Every `by`th step from one to another, both included. */
const steps = (from: number, to: number, by: number) =>
  Array.from({ length: (to - from) / by + 1 }, (_, i) => from + i * by);
const CUTS = {
  wide: {
    folder: "land",
    columns: 128,
    rows: 72,
    places: taken(63, [...steps(0, 16, 2), ...steps(17, 42, 1), ...steps(45, 63, 3)]),
  },
  tall: {
    folder: "port",
    columns: 54,
    rows: 96,
    places: taken(47, [...steps(0, 12, 2), ...steps(13, 32, 1), ...steps(35, 47, 3)]),
  },
} satisfies Record<string, Cut>;
const TALL = "(max-aspect-ratio: 4/5)";
/** The last picture is reached here, the rest of the way belongs to the light. */
const FILM_ENDS = 0.88;
/** Where the parcel is open and everything lies above it. */
const OPEN = 0.69;

type Card = "return" | "refund" | "invoice" | "warranty";
const CARDS: { key: Card; label: PlainMessage; icon: typeof Undo2; place: string; from: number }[] = [
  {
    key: "return",
    label: "Send it back",
    icon: Undo2,
    place: "left-[6%] top-[33%] lg:left-[17%] lg:top-[30%]",
    from: 0.5,
  },
  {
    key: "refund",
    label: "The refund",
    icon: HandCoins,
    place: "right-[6%] top-[21%] lg:right-[20%] lg:top-[20%]",
    from: 0.53,
  },
  {
    key: "invoice",
    label: "The invoice",
    icon: FileText,
    place: "left-[10%] top-[60%] lg:left-[22%] lg:top-[60%]",
    from: 0.56,
  },
  {
    key: "warranty",
    label: "If it breaks",
    icon: ShieldCheck,
    place: "right-[5%] top-[49%] lg:right-[15%] lg:top-[53%]",
    from: 0.59,
  },
];

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const between = (from: number, to: number, x: number) => {
  const part = clamp((x - from) / (to - from));
  return part * part * (3 - 2 * part);
};

export function Film({ values, example }: { values: Record<Card, string>; example: string }) {
  const t = useT();
  const track = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = track.current!;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    if (calm.matches || connection?.saveData) {
      root.dataset.still = "true";
      return;
    }
    const part = (name: string) => root.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
    const canvas = root.querySelector("canvas")!;
    const lens = part("lens");
    const tall = matchMedia(TALL);
    const camera = { at: 0, calm: 0 };
    let painter: ReturnType<typeof createPainter> = null;
    let ratio = 1;
    // A slow graphics card gets fewer points while the camera moves. As soon as it stands still, it is all there again.
    let share = 1;
    let slow = 0;
    let last = { time: 0, frame: 0, at: 0 };
    let due = false;

    function fit(points: number) {
      // The pictures are not sharper than this, more points would only cost time.
      const density = Math.min(devicePixelRatio, 2, 2560 / lens.offsetWidth) * points;
      const width = Math.round(lens.offsetWidth * density);
      if (width === canvas.width) return;
      canvas.width = width;
      canvas.height = Math.round(lens.offsetHeight * density);
    }

    function draw() {
      const now = { time: performance.now(), frame: gsap.ticker.frame, at: camera.at };
      const took = now.time - last.time;
      // Only pictures that follow each other while the camera moves say something about the speed.
      const counts = now.frame === last.frame + 1 && now.at !== last.at;
      last = now;
      if (counts) {
        // Without a graphics card a picture takes far longer. Then there is no point in waiting for proof.
        slow = took > 80 ? slow + 3 : took > 30 ? slow + 1 : Math.max(0, slow - 1);
        if (slow > 5 && share > 0.35) {
          share *= 0.7;
          slow = 0;
        }
      }
      fit(camera.calm > 0.99 ? 1 : share);
      const { at } = camera;
      const width = Math.max(canvas.width, canvas.height * ratio);
      const height = width / ratio;
      // On a narrow window the door stays in the picture. Further in the parcel is in the middle.
      const x = 0.7 - 0.2 * between(0.15, 0.5, at);
      const y = 1 - 0.5 * between(0.2, 0.5, at);
      const cover: Parameters<NonNullable<typeof painter>["draw"]>[1] = [
        width / canvas.width,
        height / canvas.height,
        (1 - width / canvas.width) * x,
        (1 - height / canvas.height) * y,
      ];
      const drawn = painter?.draw(clamp(at / FILM_ENDS), cover, camera.calm);
      if (drawn) canvas.dataset.ready = "";
    }
    // Several movements ask for a new picture in the same moment. It is drawn once.
    const ask = () => (due = true);
    const tick = () => {
      if (!due) return;
      due = false;
      draw();
    };
    gsap.ticker.add(tick);

    // One time line for the whole section, its length is 1. The scroll position moves it back and forth.
    const rest = gsap.quickTo(camera, "calm", { duration: 0.4, ease: "power2.out", onUpdate: ask });
    const story = gsap.context(() => {
      const line = gsap.timeline({
        defaults: { ease: "power1.inOut" },
        scrollTrigger: {
          trigger: root,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.3,
          onUpdate: () => rest(0),
          onScrubComplete: () => rest(1),
        },
      });
      line
        .to(camera, { at: 1, duration: 1, ease: "none", onUpdate: ask }, 0)
        .to(part("title"), { autoAlpha: 0, y: -70, duration: 0.12 }, 0.05)
        .fromTo(part("pause"), { autoAlpha: 0, y: 50 }, { autoAlpha: 1, y: 0, duration: 0.07 }, 0.19)
        .to(part("pause"), { autoAlpha: 0, y: -50, duration: 0.07 }, 0.34)
        .fromTo(part("note"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.04 }, 0.6)
        .to(part("note"), { autoAlpha: 0, duration: 0.08 }, 0.72)
        .to(part("white"), { opacity: 1, duration: 0.15 }, 0.8);
      gsap.utils.toArray<HTMLElement>("[data-from]", root).forEach((card, i) => {
        const side = i % 2 ? 1 : -1;
        line
          .fromTo(
            card,
            { autoAlpha: 0, x: side * -90, y: 190, scale: 0.45, rotation: side * 14 },
            { autoAlpha: 1, x: 0, y: 0, scale: 1, rotation: 0, duration: 0.09, ease: "back.out(1.3)" },
            Number(card.dataset.from),
          )
          .to(card, { autoAlpha: 0, x: side * 260, y: -120, scale: 1.9, duration: 0.12, ease: "power1.in" }, 0.72);
      });
    }, root);

    const lean = (element: HTMLElement, property: "x" | "y") =>
      gsap.quickTo(element, property, { duration: 0.9, ease: "power3.out" });
    const cards = part("cards");
    const leaning = [
      { x: lean(lens, "x"), y: lean(lens, "y"), by: -14 },
      { x: lean(cards, "x"), y: lean(cards, "y"), by: 16 },
    ];

    function start() {
      const cut = tall.matches ? CUTS.tall : CUTS.wide;
      ratio = tall.matches ? 9 / 16 : 16 / 9;
      painter?.stop();
      painter = createPainter(canvas, FOLDER, cut, ask);
      if (painter) void painter.load();
      // Without a graphics card the first picture stands there, like with reduced motion.
      else root.dataset.still = "true";
    }
    const resize = () => {
      canvas.height = Math.round((lens.offsetHeight * canvas.width) / lens.offsetWidth);
      draw();
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const x = (event.clientX / innerWidth) * 2 - 1;
      const y = (event.clientY / innerHeight) * 2 - 1;
      for (const layer of leaning) {
        layer.x(x * layer.by);
        layer.y(y * layer.by * 0.65);
      }
    };

    // The page itself comes first, the film after it.
    if (document.readyState === "complete") start();
    else addEventListener("load", start, { once: true });
    const size = new ResizeObserver(resize);
    size.observe(root.firstElementChild!);
    root.addEventListener("pointermove", move, { passive: true });
    tall.addEventListener("change", start);
    const lost = (event: Event) => event.preventDefault();
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", start);
    return () => {
      gsap.ticker.remove(tick);
      painter?.stop();
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", start);
      story.revert();
      size.disconnect();
      removeEventListener("load", start);
      root.removeEventListener("pointermove", move);
      gsap.killTweensOf([lens, cards, camera]);
      tall.removeEventListener("change", start);
    };
  }, []);

  /** Scrolls to the open parcel at a pace one can follow. Any wheel, touch or key takes over at once. */
  function open() {
    const box = track.current!.getBoundingClientRect();
    const from = scrollY;
    const to = scrollY + box.top + (box.height - innerHeight) * OPEN;
    const stop = new AbortController();
    for (const type of ["wheel", "touchstart", "keydown", "pointerdown"])
      addEventListener(type, () => stop.abort(), { signal: stop.signal, passive: true });
    let began = 0;
    const go = (now: number) => {
      if (stop.signal.aborted) return;
      began ||= now;
      const part = between(0, 3400, now - began);
      scrollTo({ top: from + (to - from) * part, behavior: "instant" });
      if (part < 1) requestAnimationFrame(go);
      else stop.abort();
    };
    requestAnimationFrame(go);
  }

  let word = 0;
  const words = (text: string) =>
    text.split(" ").map((w) => (
      <span key={w}>
        <span className={styles.word}>
          <span style={{ "--i": word++ } as React.CSSProperties}>{w}</span>
        </span>{" "}
      </span>
    ));

  return (
    <section ref={track} className={styles.track} data-still="false" data-film>
      <div className={styles.stage}>
        <div data-part="lens" className={styles.lens}>
          <picture>
            <source media={TALL} srcSet={`${FOLDER}/tall.webp`} />
            {/* The first picture of the film in two cuts. next/image cannot choose between two pictures. */}
            <img
              src={`${FOLDER}/wide.webp`}
              alt={t("A parcel on the doorstep in front of a green front door")}
              fetchPriority="high"
              className={styles.picture}
            />
          </picture>
          <canvas aria-hidden className={styles.canvas} />
        </div>

        <div
          data-part="title"
          className={cn(
            styles.title,
            "absolute inset-x-0 top-0 mx-auto w-full max-w-[96rem] px-4 pt-[5.5rem] sm:px-8 lg:px-12 lg:pt-[clamp(7rem,19vh,13rem)]",
          )}
        >
          <h1 className="text-[clamp(2.75rem,12.4vw,4rem)] leading-[0.98] font-semibold tracking-[-0.045em] lg:text-[clamp(4.25rem,6.1vw,7.25rem)]">
            <span className="block">{words(t("Your parcel is here."))}</span>
            <span className="block lg:max-w-[8.6em]">{words(t("We'll remember the rest."))}</span>
          </h1>
          <div className={styles.late}>
            <p className="mt-4 max-w-[30rem] text-[1.0625rem] leading-[1.5rem] sm:text-xl lg:mt-7 lg:text-[1.375rem] lg:leading-[1.875rem]">
              {t(
                "OWNLY AI remembers how long you can send it back, which refund is still missing and where the invoice is.",
              )}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3 lg:mt-8">
              <Button asChild size="lg">
                <Link href="/signup">{t("Create account")}</Link>
              </Button>
              <Button size="lg" variant="secondary" onClick={open} className={styles.open}>
                {t("Open the parcel")}
              </Button>
            </div>
            <p className="mt-4 text-sm max-lg:hidden">{t("Free. No access to your inbox.")}</p>
          </div>
        </div>

        <p
          data-part="pause"
          className={cn(
            styles.act,
            "absolute top-[24%] left-12 max-w-[4.6em] text-[clamp(3rem,5.4vw,6.5rem)] leading-none font-semibold tracking-[-0.045em] max-lg:hidden",
          )}
        >
          {t("Unpack it first.")}
        </p>

        <div data-part="cards" className="pointer-events-none absolute inset-0">
          {CARDS.map(({ key, label, icon: Icon, place, from }) => (
            <div
              key={key}
              data-from={from}
              className={cn(
                styles.act,
                place,
                "absolute flex items-center gap-3 rounded-lg bg-surface p-3 pr-4 shadow-float lg:gap-4 lg:rounded-xl lg:p-4 lg:pr-7",
              )}
            >
              <span
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-md lg:size-12 lg:rounded-lg",
                  key === "return" ? "bg-accent text-canvas" : "bg-sunken text-muted",
                )}
              >
                <Icon aria-hidden strokeWidth={1.8} className="size-[18px] lg:size-6" />
              </span>
              <span>
                <span className="block text-sm text-muted lg:text-base">{t(label)}</span>
                <span className="block font-semibold whitespace-nowrap lg:text-[1.375rem] lg:leading-7">
                  {values[key]}
                </span>
              </span>
            </div>
          ))}
        </div>
        <p
          data-part="note"
          className={cn(
            styles.act,
            "absolute bottom-6 left-1/2 -translate-x-1/2 rounded-md bg-surface px-3 py-1.5 text-sm whitespace-nowrap shadow-raise",
          )}
        >
          {example}
        </p>
        <div data-part="white" className={styles.white} />
      </div>
    </section>
  );
}
