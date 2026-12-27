"use client";

import { FileText, HandCoins, ShieldCheck, Undo2, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { LogoMark } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/client";
import type { PlainMessage } from "@/i18n/translate";
import { cn } from "@/lib/utils";
import styles from "./parcel.module.css";

type Vars = CSSProperties & Record<`--${string}`, string>;

/** Angles in degrees. The parcel rests half turned, so three of its sides show. */
const REST = { x: -22, y: -32 };
const PULL = 60;
const DAMP = 13;

const SIDES: { name: string; style: Vars }[] = [
  {
    name: "back",
    style: {
      "--span": "var(--w)",
      "--turn": "180deg",
      "--out": "calc(var(--d) / 2)",
      "--shade": "var(--kraft-side)",
      "--lit": "var(--kraft-light)",
      "--closed": "270deg",
      "--opened": "138deg",
      "--soon": "320ms",
      "--late": "120ms",
    },
  },
  {
    name: "left",
    style: {
      "--span": "var(--d)",
      "--turn": "-90deg",
      "--out": "calc(var(--w) / 2)",
      "--shade": "var(--kraft-side)",
      "--lit": "var(--kraft)",
      "--closed": "271.5deg",
      "--opened": "104deg",
      "--soon": "440ms",
      "--late": "0ms",
    },
  },
  {
    name: "right",
    style: {
      "--span": "var(--d)",
      "--turn": "90deg",
      "--out": "calc(var(--w) / 2)",
      "--shade": "var(--kraft-side)",
      "--lit": "var(--kraft-light)",
      "--closed": "271.5deg",
      "--opened": "84deg",
      "--soon": "500ms",
      "--late": "0ms",
    },
  },
  {
    name: "front",
    style: {
      "--span": "var(--w)",
      "--turn": "0deg",
      "--out": "calc(var(--d) / 2)",
      "--shade": "var(--kraft)",
      "--lit": "var(--kraft-light)",
      "--closed": "270deg",
      "--opened": "102deg",
      "--soon": "260ms",
      "--late": "180ms",
    },
  },
];

type Item = { key: string; icon: LucideIcon; label: PlainMessage; about: PlainMessage; place: Vars };
const ITEMS: Item[] = [
  {
    key: "refund",
    icon: HandCoins,
    label: "The refund",
    about: "If the money hasn't come after two weeks, you see it, with a ready-made message to the shop.",
    place: { "--x": "-128px", "--y": "-262px", "--z": "20px", "--wait": "760ms" },
  },
  {
    key: "warranty",
    icon: ShieldCheck,
    label: "If it breaks",
    about: "If it breaks, you see how long you still have rights against the shop.",
    place: { "--x": "122px", "--y": "-286px", "--z": "40px", "--wait": "860ms" },
  },
  {
    key: "return",
    icon: Undo2,
    label: "Send it back",
    about: "The return window usually depends on the day the parcel arrives. You see how many days are left.",
    place: { "--x": "-94px", "--y": "-158px", "--z": "110px", "--wait": "620ms" },
  },
  {
    key: "invoice",
    icon: FileText,
    label: "The invoice",
    about: "The invoice stays with the purchase, so you find it when you need it.",
    place: { "--x": "142px", "--y": "-176px", "--z": "90px", "--wait": "700ms" },
  },
];

/** Thick and thin bars that look like a code and say nothing. */
const BARS = [2, 1, 3, 1, 1, 2, 4, 1, 2, 1, 3, 2, 1, 1, 4, 2, 1, 3, 1, 2, 1, 1, 3, 2];
const barStart = (index: number) => BARS.slice(0, index).reduce((sum, width) => sum + width + 2, 0);
const Barcode = () => (
  <svg viewBox="0 0 92 26" className="h-6 w-[92px] fill-(--parcel-print)" aria-hidden>
    {BARS.map((width, i) => (
      <rect key={i} x={barStart(i)} width={width} height="26" />
    ))}
  </svg>
);

/**
 * The parcel of the start page. It opens once by itself, turns with the pointer or a finger, and gives out what
 * belongs to a purchase. The values come from the page, so they are the same dates the rest of the page counts with.
 */
export function Parcel({ values, example }: { values: Record<string, string>; example: string }) {
  const t = useT();
  const stage = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(true);
  const [picked, setPicked] = useState("return");
  // The first opening waits for the flaps. Later moves answer at once.
  const [ready, setReady] = useState(false);
  const motion = useRef({ x: REST.x, y: REST.y, vx: 0, vy: 0, tx: REST.x, ty: REST.y, frame: 0, last: 0 });
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);

  useEffect(() => {
    const m = motion.current;
    const timer = setTimeout(() => setReady(true), 1900);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(m.frame);
      m.frame = 0;
    };
  }, []);

  /** One spring for both angles. It sleeps as soon as the parcel stands still. */
  const step = (now: number) => {
    const m = motion.current;
    const dt = Math.min(0.032, (now - m.last) / 1000);
    m.last = now;
    m.vx += ((m.tx - m.x) * PULL - m.vx * DAMP) * dt;
    m.vy += ((m.ty - m.y) * PULL - m.vy * DAMP) * dt;
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    const still = Math.abs(m.tx - m.x) + Math.abs(m.ty - m.y) < 0.02 && Math.abs(m.vx) + Math.abs(m.vy) < 0.05;
    stage.current?.style.setProperty("--rx", `${m.x.toFixed(2)}deg`);
    stage.current?.style.setProperty("--ry", `${m.y.toFixed(2)}deg`);
    m.frame = still ? 0 : requestAnimationFrame(step);
  };
  const aim = (x: number, y: number) => {
    const m = motion.current;
    m.tx = x;
    m.ty = y;
    if (m.frame) return;
    m.last = performance.now();
    m.frame = requestAnimationFrame(step);
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d) {
      const dx = e.clientX - d.x;
      if (!d.moved && Math.abs(dx) < 6) return;
      if (!d.moved) {
        d.moved = true;
        e.currentTarget.setPointerCapture(d.id);
        e.currentTarget.dataset.drag = "true";
      }
      aim(Math.max(-50, Math.min(-6, REST.x - (e.clientY - d.y) * 0.12)), REST.y + dx * 0.6);
      return;
    }
    if (e.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = e.currentTarget.getBoundingClientRect();
    aim(
      REST.x - ((e.clientY - box.top) / box.height - 0.5) * 12,
      REST.y + ((e.clientX - box.left) / box.width - 0.5) * 26,
    );
  };
  const onEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.moved) {
      // Back to the front by the shorter way round.
      const m = motion.current;
      m.y -= 360 * Math.round((m.y - REST.y) / 360);
    }
    drag.current = null;
    delete e.currentTarget.dataset.drag;
    aim(REST.x, REST.y);
  };

  const item = ITEMS.find((i) => i.key === picked)!;
  return (
    <div className="min-w-0">
      <div
        ref={stage}
        className={styles.stage}
        data-open={open}
        data-ready={ready}
        onPointerDown={(e) => {
          if (e.button === 0) drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
        }}
        onPointerMove={onMove}
        onPointerUp={onEnd}
        onPointerCancel={onEnd}
        onPointerLeave={onEnd}
      >
        <div className={styles.scene}>
          <div aria-hidden className={styles.ground} />
          <div aria-hidden className={styles.floor} />
          {SIDES.map(({ name, style }) => (
            <div key={name} aria-hidden className={styles.side} style={style}>
              <div className={styles.inside} />
              <div className={styles.wall}>
                {(name === "left" || name === "right") && <span className={styles.tapeEnd} />}
                {name === "front" && (
                  <div className="absolute right-4 bottom-3.5 grid w-[132px] gap-2 rounded-[4px] bg-(--parcel-paper) p-2.5">
                    <LogoMark className="size-5 [&_.stroke-accent]:stroke-(--parcel-tape) [&_.stroke-ink]:stroke-(--parcel-print)" />
                    <span className="grid gap-1">
                      <span className="h-1 w-16 rounded-full bg-(--parcel-print-soft)" />
                      <span className="h-1 w-24 rounded-full bg-(--parcel-print-soft)" />
                    </span>
                    <Barcode />
                  </div>
                )}
                {name === "right" && (
                  <svg
                    viewBox="0 0 64 40"
                    className="absolute bottom-5 left-5 w-14 fill-none stroke-(--kraft-deep)"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M16 31V8m-8 8 8-8 8 8M48 31V8m-8 8 8-8 8 8M6 38h52" />
                  </svg>
                )}
              </div>
              <div className={styles.flap}>
                <span className={styles.flapInside} />
                <span className={styles.flapOutside}>
                  {(name === "front" || name === "back") && <span className={styles.tape} />}
                </span>
              </div>
            </div>
          ))}
          {ITEMS.map(({ key, icon: Icon, label, place }) => (
            <button
              key={key}
              type="button"
              aria-pressed={picked === key}
              style={place}
              onClick={() => setPicked(key)}
              className={cn(
                styles.card,
                "flex items-center gap-3 rounded-lg bg-surface p-3 text-left shadow-float focus-visible:outline-offset-2",
              )}
            >
              <span
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-md transition-colors",
                  picked === key ? "bg-accent text-canvas" : "bg-sunken text-muted",
                )}
              >
                <Icon aria-hidden className="size-[18px]" strokeWidth={1.8} />
              </span>
              <span className="min-w-0">
                <span className="block text-sm text-muted">{t(label)}</span>
                <span className="block font-semibold whitespace-nowrap">{values[key]}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="relative mx-auto mt-2 flex max-w-lg items-start gap-4 noscript:hidden">
        <p className="min-h-[4.125rem] flex-1 text-sm text-muted" aria-live="polite">
          <span className="block font-medium text-ink">{example}</span>
          {open ? t(item.about) : t("Closed again. Everything stays inside.")}
        </p>
        <Button variant="secondary" size="sm" className="shrink-0" onClick={() => setOpen(!open)}>
          {open ? t("Close the parcel") : t("Open the parcel")}
        </Button>
      </div>
    </div>
  );
}
