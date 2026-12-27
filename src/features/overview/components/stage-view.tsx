"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { useT } from "@/i18n/client";
import { addDays } from "@/lib/dates";
import { formatDay, formatNear } from "@/lib/format";
import type { Period, Scene, View } from "../scene";
import { arrangeSpending, arrangeStations, arrangeTime, reachOf } from "../stage/arrange";
import type { Free } from "../stage/camera";
import type { Label, Show, Stage } from "../stage/stage";

export type StageControl = { day: (day: number, smooth?: boolean) => void };

/** The Mondays ahead, to have a scale on the floor. */
function weeks(scene: Scene, reach: number) {
  const weekday = new Date(`${scene.today}T00:00:00Z`).getUTCDay();
  const list: { at: number; text: string }[] = [];
  for (let at = (8 - weekday) % 7; at <= reach + 7; at += 7)
    if (at > 2) list.push({ at, text: formatDay(addDays(scene.today, at), scene.locale) });
  return list;
}

/** Most wanted first: the parcels of the first views have to carry their names. */
function labelsOf(scene: Scene): Label[] {
  const { next, deliveries, money, documents } = scene.views;
  const spent = scene.periods.flatMap((p) => p.columns.flatMap((c) => c.blocks));
  const ids = [next, deliveries, money, documents].flatMap((v) => v.items.slice(0, 12)).concat(spent as never[]);
  return [...new Set(ids.map((i) => i.id))].map((id) => {
    const { shop, title } = scene.cards[id]!;
    return { id, shop, title: title === shop ? "" : title };
  });
}

/**
 * The parcels. A picture of the list beside it, therefore hidden from screen readers and never needed: without WebGL it
 * reports `onFail`, and the page shows lines instead.
 */
export function StageView({
  scene,
  view,
  period,
  selected,
  hovered,
  around,
  control,
  onPick,
  onHover,
  onDay,
  onFail,
}: {
  scene: Scene;
  view: View;
  period: Period;
  selected: string | null;
  hovered: string | null;
  /** Everything that lies on top of the scene. */
  around: RefObject<HTMLElement | null>[];
  control: RefObject<StageControl | null>;
  onPick: (id: string | null) => void;
  onHover: (id: string | null) => void;
  onDay: (day: number) => void;
  onFail: () => void;
}) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const latest = useRef({ onPick, onHover, onDay, onFail });
  useEffect(() => {
    latest.current = { onPick, onHover, onDay, onFail };
  });

  useEffect(() => {
    let made: Stage | null = null;
    let gone = false;
    const lost = () => latest.current.onFail();
    const element = canvas.current!;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    void Promise.all([import("../stage/stage"), document.fonts.ready])
      .then(([{ createStage }]) => {
        if (gone) return;
        made = createStage(element, layer.current!, calm, {
          onPick: (id) => latest.current.onPick(id),
          onHover: (id) => latest.current.onHover(id),
          onDay: (day) => latest.current.onDay(day),
        });
        if (!made) return lost();
        element.addEventListener("webglcontextlost", lost);
        control.current = { day: made.day };
        setStage(made);
      })
      .catch(lost);
    return () => {
      gone = true;
      element.removeEventListener("webglcontextlost", lost);
      control.current = null;
      made?.destroy();
    };
  }, [control]);

  // Measures the scene and what lies on it, so that no parcel hides behind a text.
  useEffect(() => {
    if (!stage) return;
    const measure = () => {
      const area = box.current!.getBoundingClientRect();
      const free: Free = { left: 16, top: 12, right: area.width - 16, bottom: area.height - 12 };
      for (const { current } of around) {
        if (!current) continue;
        const r = current.getBoundingClientRect();
        if (r.bottom <= area.top + 1 || r.top >= area.bottom - 1) continue;
        if (r.left > area.left + area.width / 2) free.right = r.left - area.left - 24;
        else if (r.top < area.top + area.height / 3) free.top = r.bottom - area.top + 12;
        else free.bottom = Math.min(free.bottom, r.top - area.top - 12);
      }
      stage.resize(area.width, area.height, free);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box.current!);
    for (const { current } of around) if (current) observer.observe(current);
    return () => observer.disconnect();
  }, [stage, around]);

  useEffect(() => stage?.print(labelsOf(scene)), [stage, scene]);

  useEffect(() => {
    if (!stage) return;
    const reach = reachOf(view.items);
    const show: Show =
      view.id === "next"
        ? {
            look: "time",
            arrangement: arrangeTime(view, weeks(scene, reach)),
            time: {
              items: view.items,
              reach,
              overText: t("over||return window"),
              dayText: (day) =>
                day === 0 ? t("Today") : formatNear(addDays(scene.today, day), scene.locale, scene.today),
            },
          }
        : view.id === "spending"
          ? { look: "spending", arrangement: arrangeSpending(period), time: null }
          : { look: "stations", arrangement: arrangeStations(view, (n) => t("{n} more", { n })), time: null };
    stage.show(show);
  }, [stage, scene, view, period, t]);

  useEffect(() => stage?.select(selected), [stage, selected, view]);
  useEffect(() => {
    const card = hovered ? scene.cards[hovered] : undefined;
    stage?.hover(hovered, card && (card.title === card.shop ? card.shop : `${card.title}, ${card.shop}`));
  }, [stage, hovered, scene]);

  useEffect(() => {
    if (!stage) return;
    const repaint = () => stage.repaint();
    const observer = new MutationObserver(repaint);
    observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    dark.addEventListener("change", repaint);
    return () => {
      observer.disconnect();
      dark.removeEventListener("change", repaint);
    };
  }, [stage]);

  return (
    <div ref={box} aria-hidden className="absolute inset-0 overflow-clip select-none lg:rounded-xl">
      <canvas ref={canvas} data-ready={stage ? "" : undefined} className="absolute inset-0 size-full touch-pan-y" />
      <div ref={layer} className="pointer-events-none absolute inset-0" />
    </div>
  );
}
