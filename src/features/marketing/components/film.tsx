"use client";

import { FileText, HandCoins, ShieldCheck, Undo2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/client";
import type { PlainMessage } from "@/i18n/translate";
import { cn } from "@/lib/utils";
import styles from "./film.module.css";

/** Rendered for this page, see docs/design/film.md. The folder's number changes with the pictures, so they can be kept for good. */
const FOLDER = "/film/1";
const CUTS = { wide: { folder: "land", count: 64 }, tall: { folder: "port", count: 48 } };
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

/** First every eighth picture, then the gaps: the film can be scrolled early and gets smoother while it loads. */
const loadingOrder = (count: number) =>
  [8, 4, 2, 1].flatMap((step) =>
    Array.from({ length: count }, (_, i) => i).filter((i) => i % step === 0 && (step === 8 || i % (step * 2) !== 0)),
  );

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
    const [lens, title, pause, note, white] = ["lens", "title", "pause", "note", "white"].map(part) as HTMLElement[];
    const cards = [...root.querySelectorAll<HTMLElement>("[data-from]")];
    const context = canvas.getContext("2d")!;
    const tall = matchMedia(TALL);
    let pictures: (HTMLImageElement | undefined)[] = [];
    let run = 0;
    let shown = -1;
    let position = 0;
    let frame = 0;
    const pointer = { x: 0, y: 0, atX: 0, atY: 0 };

    const progress = () => {
      const box = root.getBoundingClientRect();
      return clamp(-box.top / (box.height - innerHeight));
    };
    const show = (element: HTMLElement, opacity: number, transform: string) => {
      element.style.opacity = String(opacity);
      element.style.transform = transform;
      element.style.visibility = opacity > 0.01 ? "visible" : "hidden";
    };

    function draw(at: number) {
      const wanted = Math.round(clamp(at / FILM_ENDS) * (pictures.length - 1));
      let best = -1;
      for (let i = 0; i < pictures.length; i++)
        if (pictures[i] && (best < 0 || Math.abs(i - wanted) < Math.abs(best - wanted))) best = i;
      if (best < 0 || best === shown) return;
      const picture = pictures[best]!;
      const scale = Math.max(canvas.width / picture.naturalWidth, canvas.height / picture.naturalHeight);
      const width = picture.naturalWidth * scale;
      const height = picture.naturalHeight * scale;
      // On a narrow window the door stays in the picture. Further in the parcel is in the middle.
      const x = 0.7 - 0.2 * between(0.15, 0.5, at);
      context.drawImage(
        picture,
        (canvas.width - width) * x,
        (canvas.height - height) * (1 - 0.5 * between(0.2, 0.5, at)),
        width,
        height,
      );
      shown = best;
      canvas.dataset.ready = "";
    }

    function step() {
      frame = 0;
      const target = progress();
      position += (target - position) * 0.16;
      if (Math.abs(target - position) < 0.0004) position = target;
      pointer.atX += (pointer.x - pointer.atX) * 0.07;
      pointer.atY += (pointer.y - pointer.atY) * 0.07;
      draw(position);
      lens!.style.transform = `translate(${pointer.atX * -14}px, ${pointer.atY * -9}px)`;
      const gone = between(0.05, 0.17, position);
      show(title!, 1 - gone, `translateY(${gone * -70}px)`);
      const pauseIn = between(0.19, 0.26, position);
      const pauseOut = between(0.34, 0.41, position);
      show(pause!, pauseIn * (1 - pauseOut), `translateY(${(1 - pauseIn) * 50 - pauseOut * 50}px)`);
      const past = between(0.72, 0.84, position);
      cards.forEach((card, i) => {
        const up = between(Number(card.dataset.from), Number(card.dataset.from) + 0.09, position);
        const side = i % 2 ? 1 : -1;
        const drift = 6 + i * 3;
        show(
          card,
          up * (1 - past),
          `translate(${(1 - up) * -side * 90 + past * side * 260 + pointer.atX * drift}px, ${(1 - up) * 190 - past * 120 + pointer.atY * drift}px) scale(${0.45 + 0.55 * up + past * 0.9}) rotate(${(1 - up) * side * 14}deg)`,
        );
      });
      show(note!, between(0.6, 0.64, position) * (1 - past), "none");
      white!.style.opacity = String(between(0.8, 0.95, position));
      const resting =
        position === target && Math.abs(pointer.x - pointer.atX) + Math.abs(pointer.y - pointer.atY) < 0.002;
      if (!resting) wake();
    }
    const wake = () => {
      frame ||= requestAnimationFrame(step);
    };

    async function load() {
      const cut = tall.matches ? CUTS.tall : CUTS.wide;
      const mine = ++run;
      pictures = Array.from({ length: cut.count });
      shown = -1;
      const waiting = loadingOrder(cut.count);
      const worker = async () => {
        for (let i = waiting.shift(); i !== undefined; i = waiting.shift()) {
          const picture = new Image();
          picture.src = `${FOLDER}/${cut.folder}/${String(i).padStart(3, "0")}.webp`;
          // A picture that does not arrive is left out, its neighbour stands in.
          const arrived = await picture.decode().then(
            () => true,
            () => false,
          );
          if (mine !== run) return;
          if (arrived) {
            pictures[i] = picture;
            shown = -1;
            wake();
          }
        }
      };
      await Promise.all(Array.from({ length: 6 }, worker));
    }
    const resize = () => {
      const density = Math.min(devicePixelRatio, 2);
      const box = lens!.getBoundingClientRect();
      canvas.width = Math.round(box.width * density);
      canvas.height = Math.round(box.height * density);
      shown = -1;
      wake();
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer.x = (event.clientX / innerWidth) * 2 - 1;
      pointer.y = (event.clientY / innerHeight) * 2 - 1;
      if (progress() < 1) wake();
    };

    // The page itself comes first, the film after it.
    const start = () => void load();
    if (document.readyState === "complete") start();
    else addEventListener("load", start, { once: true });
    const size = new ResizeObserver(resize);
    size.observe(root.firstElementChild!);
    position = progress();
    addEventListener("scroll", wake, { passive: true });
    addEventListener("pointermove", move, { passive: true });
    tall.addEventListener("change", start);
    return () => {
      run++;
      cancelAnimationFrame(frame);
      size.disconnect();
      removeEventListener("load", start);
      removeEventListener("scroll", wake);
      removeEventListener("pointermove", move);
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
          className="absolute inset-x-0 top-0 mx-auto w-full max-w-[96rem] px-4 pt-[5.5rem] sm:px-8 lg:px-12 lg:pt-[clamp(7rem,19vh,13rem)]"
        >
          <h1 className="text-[clamp(2.75rem,12.4vw,4rem)] leading-[0.98] font-semibold tracking-[-0.045em] lg:text-[clamp(4.25rem,6.6vw,8rem)]">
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
