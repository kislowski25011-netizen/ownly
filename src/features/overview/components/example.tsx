"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Period, Scene, View } from "../scene";
import { StageView, type StageControl } from "./stage-view";

const NO_PERIOD: Period = { months: 1, title: "", second: null, columns: [], others: null };

/** The first visit: what to do, and one example parcel on the time line. A press opens it. */
export function ExampleDesk({
  scene,
  view,
  caption,
  plain,
  children,
}: {
  scene: Scene;
  view: View;
  caption: ReactNode;
  /** The same example as a line, for screen readers and for browsers without 3D. */
  plain: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const control = useRef<StageControl | null>(null);
  const [header, below] = [useRef<HTMLDivElement>(null), useRef<HTMLElement>(null)];
  const around = useMemo(() => [header, below], [header, below]);
  return (
    <div data-desk={failed ? undefined : ""} className={cn("flex flex-col", !failed && "lg:absolute lg:inset-0")}>
      <div
        ref={header}
        className={cn(
          "relative z-1",
          !failed &&
            "lg:pointer-events-none lg:px-10 lg:pt-10 short:pt-7 lg:[&_a]:pointer-events-auto lg:[&_button]:pointer-events-auto",
        )}
      >
        {children}
      </div>
      {!failed && (
        <div className="relative -mx-4 mt-4 h-72 sm:-mx-6 sm:h-96 lg:absolute lg:inset-0 lg:m-0 lg:h-auto">
          <StageView
            scene={scene}
            view={view}
            period={NO_PERIOD}
            selected={open}
            hovered={null}
            around={around}
            control={control}
            onPick={(id) => setOpen(id === open ? null : id)}
            onHover={() => undefined}
            onDay={() => undefined}
            onFail={() => setFailed(true)}
          />
        </div>
      )}
      <figure
        ref={below}
        className={cn("relative z-1", failed ? "mt-8" : "mt-2 lg:absolute lg:bottom-8 lg:left-10 lg:mt-0")}
      >
        <figcaption className="text-sm text-muted">{caption}</figcaption>
        <div className={cn(!failed && "sr-only")}>{plain}</div>
      </figure>
    </div>
  );
}
