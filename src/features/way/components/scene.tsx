"use client";

/* eslint-disable @next/next/no-img-element -- The pictures are made for this in one size. next/image would only add a detour. */

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import styles from "./scene.module.css";

/** Made by scripts/photos/way.py. The folder's number changes with the pictures, so they can be kept for good. */
const FOLDER = "/photos/way/1";

export type SceneName = "hall" | "table" | "lorry" | "van" | "lockers" | "door" | "open";

type Part = { file: string; width: number; height: number; left: number; top: number; share: number };
type Set = {
  file: string;
  width: number;
  height: number;
  /** Drives through the picture. */
  vehicle?: Part;
  /** Falls onto the table. */
  parcel?: { body: Part; shadow: Part };
};
const parcel = { width: 1962, height: 836, left: 0.04, top: 0.3098, share: 0.7665 };
const SETS: Record<SceneName, Set> = {
  hall: { file: "hall", width: 3200, height: 1356 },
  table: {
    file: "table",
    width: 2560,
    height: 1707,
    parcel: { body: { file: "parcel", ...parcel }, shadow: { file: "parcel-shadow", ...parcel } },
  },
  lorry: {
    file: "lorry-road",
    width: 2200,
    height: 3038,
    vehicle: { file: "lorry", width: 1500, height: 525, left: 0.2333, top: 0.77, share: 0.5 },
  },
  van: {
    file: "van-road",
    width: 2200,
    height: 2933,
    vehicle: { file: "van", width: 1070, height: 700, left: 0.4558, top: 0.7298, share: 0.2058 },
  },
  lockers: { file: "lockers", width: 2560, height: 1755 },
  door: { file: "door", width: 2560, height: 1707 },
  open: { file: "open", width: 2560, height: 1707 },
};

const Picture = ({ part, className, name }: { part: Part; className?: string; name: string }) => (
  <img
    src={`${FOLDER}/${part.file}.webp`}
    alt=""
    width={part.width}
    height={part.height}
    data-part={name}
    className={cn(styles.part, className)}
    style={{ left: `${part.left * 100}%`, top: `${part.top * 100}%`, width: `${part.share * 100}%` }}
  />
);

/**
 * A photo that fills its place and moves on its own. Decoration only: what it shows is written beside it. With
 * `by="scroll"` the parts stand still, and the page moves them.
 */
export function Scene({
  of,
  by = "itself",
  className,
}: {
  of: SceneName;
  by?: "itself" | "scroll";
  className?: string;
}) {
  const t = useT();
  const frame = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"wait" | "play" | "pause">("wait");
  const { file, width, height, vehicle, parcel: thing } = SETS[of];

  useEffect(() => {
    let left = false;
    const images = [...frame.current!.querySelectorAll("img")];
    // A van that drives into a picture that is not there yet would jerk.
    void Promise.allSettled(images.map((image) => image.decode())).then(() => {
      if (!left) setState((now) => (now === "wait" ? "play" : now));
    });
    return () => {
      left = true;
    };
  }, []);

  return (
    <div className={cn("absolute inset-0 overflow-clip bg-sunken", className)}>
      <div ref={frame} aria-hidden data-scene={of} data-state={state} data-by={by} className={styles.frame}>
        <div data-part="set" className={styles.set} style={{ "--ar": width / height } as CSSProperties}>
          <img
            src={`${FOLDER}/${file}.webp`}
            alt=""
            width={width}
            height={height}
            data-part="ground"
            className={styles.ground}
          />
          {vehicle && (
            <>
              <div className={styles.verge}>
                <div
                  data-part="verge"
                  className={styles.streaks}
                  style={{ backgroundImage: `url(${FOLDER}/streaks.webp)` }}
                />
              </div>
              <div data-part="way" className={styles.way}>
                <Picture part={vehicle} name="vehicle" className={styles.vehicle} />
              </div>
            </>
          )}
          {thing && (
            <>
              <Picture part={thing.shadow} name="shadow" className={styles.shadow} />
              <Picture part={thing.body} name="parcel" className={styles.parcel} />
            </>
          )}
        </div>
      </div>
      {vehicle && by === "itself" && (
        <button
          type="button"
          onClick={() => setState(state === "pause" ? "play" : "pause")}
          aria-label={state === "pause" ? t("Let the picture move") : t("Stop the picture")}
          className={cn(
            styles.pause,
            "absolute top-3 right-3 z-10 grid size-11 place-items-center rounded-full text-ink/70 transition-colors hover:bg-surface/70 hover:text-ink motion-reduce:hidden",
          )}
        >
          {state === "pause" ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
        </button>
      )}
    </div>
  );
}
