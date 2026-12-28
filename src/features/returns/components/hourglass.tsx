"use client";

/* eslint-disable @next/next/no-img-element -- The pictures are made for this in one size. next/image would only add a detour. */

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { sandLevels } from "../hourglass";
import styles from "./hourglass.module.css";

/** Made by scripts/photos/glass.py. The folder's number changes with the pictures, so they can be kept for good. */
const FOLDER = "/photos/glass/1";
/** One hundredth of the photo's width, the unit everything in the glass is placed with. */
const UNIT = 15;
const HEIGHT = 2241;

const Part = ({ name, width, height }: { name: "glass" | "high" | "low"; width: number; height: number }) => (
  <img src={`${FOLDER}/${name}.webp`} alt="" width={width} height={height} data-part={name} />
);

/**
 * A photo of an hourglass whose sand stands as high as there are days left. Without a known period it is empty. The
 * words beside the sand say the same in numbers.
 */
export function Hourglass({
  left,
  above,
  below,
  className,
}: {
  /** What is left, 0 to 1. Null when nobody knows. */
  left: number | null;
  above?: string | null;
  below?: string | null;
  className?: string;
}) {
  const t = useT();
  const frame = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"wait" | "play" | "pause">("wait");
  const { top, sunk } = sandLevels(left ?? 0);
  const runs = left !== null && left > 0;

  useEffect(() => {
    let gone = false;
    // The sand must not start before the glass is there.
    void Promise.allSettled([...frame.current!.querySelectorAll("img")].map((image) => image.decode())).then(() => {
      if (!gone) setState((now) => (now === "wait" ? "play" : now));
    });
    return () => {
      gone = true;
    };
  }, []);

  return (
    <div className={cn(styles.stage, className)}>
      <div
        ref={frame}
        data-state={state}
        data-runs={runs || undefined}
        className={styles.glass}
        style={{ "--top": top / UNIT, "--sunk": sunk / UNIT } as CSSProperties}
      >
        <div aria-hidden className={styles.photo}>
          <Part name="glass" width={1200} height={1793} />
          {left !== null && (
            <>
              <div className={styles.upper}>
                <Part name="high" width={600} height={700} />
              </div>
              <div className={styles.lower}>
                <div className={styles.fall} style={{ backgroundImage: `url(${FOLDER}/fall.webp)` }} />
                <Part name="low" width={640} height={620} />
              </div>
            </>
          )}
        </div>
        {above && (
          <p className={styles.mark} style={{ top: `${((top + 34) / HEIGHT) * 100}%` }}>
            {above}
          </p>
        )}
        {below && (
          <p
            className={cn(styles.mark, styles.quiet)}
            style={{ top: `${((1655 + Math.min(sunk, 400)) / HEIGHT) * 100}%` }}
          >
            {below}
          </p>
        )}
      </div>
      {runs && (
        <button
          type="button"
          onClick={() => setState(state === "pause" ? "play" : "pause")}
          aria-label={state === "pause" ? t("Let the picture move") : t("Stop the picture")}
          className="absolute top-3 right-3 z-10 grid size-11 place-items-center rounded-full text-muted transition-colors hover:bg-sunken hover:text-ink motion-reduce:hidden"
        >
          {state === "pause" ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
        </button>
      )}
    </div>
  );
}
