"use client";

import { RotateCcw } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Stage as Photo, type Thing } from "@/features/orders/components/stage";
import { Route, shareOf, type RouteStop } from "@/features/street/components/route";
import { Street } from "@/features/street/components/street";
import { STOPS } from "@/features/street/motion";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { SCENES, type Stage } from "../delivery";

export type DeliveryCard = {
  id: string;
  title: string;
  /** "Wed, 30 Dec, estimated" */
  when: string;
  stage: Stage;
  things: Thing[];
  /** What the stations below the street say. */
  stations: RouteStop[];
  panel: ReactNode;
};

/** Choose a parcel, and the van brings it. Everything the street shows is written below it as well. */
export function Deliveries({ cards }: { cards: DeliveryCard[] }) {
  const t = useT();
  const [chosen, setChosen] = useState(cards[0]!.id);
  const [again, setAgain] = useState(0);
  // The chosen one may have been removed in the meantime.
  const card = cards.find((c) => c.id === chosen) ?? cards[0]!;
  const scene = SCENES[card.stage];
  const line = useRef<HTMLSpanElement>(null);
  const drive = (x: number) => {
    if (line.current) line.current.style.transform = `scaleX(${shareOf(x, card.stations)})`;
  };
  return (
    <>
      {cards.length > 1 && (
        <fieldset className="min-w-0">
          <legend className="sr-only">{t("Choose a delivery")}</legend>
          <div className="-mx-4 flex snap-x scroll-px-4 [scrollbar-width:thin] gap-3 overflow-x-auto px-4 pt-1 pb-5 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:-mx-1 lg:scroll-px-1 lg:px-1">
            {cards.map((c) => (
              <label
                key={c.id}
                className={cn(
                  "group relative flex w-64 shrink-0 cursor-pointer snap-start items-center gap-3 rounded-lg p-2 pr-3 transition-[background-color,box-shadow] duration-200",
                  "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent",
                  c.id === card.id ? "bg-surface shadow-raise" : "hover:bg-sunken",
                )}
              >
                <input
                  type="radio"
                  name="delivery"
                  value={c.id}
                  checked={c.id === card.id}
                  onChange={() => setChosen(c.id)}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
                <Photo things={c.things} size="thumb" className="w-20 shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{c.title}</span>
                  <span className="block truncate text-sm text-muted">{c.when}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <Street
        stop={scene.stop}
        trip={`${card.id}:${again}`}
        from={again ? STOPS.warehouse : Math.max(-4, scene.stop - 26)}
        open={scene.open}
        parcel={scene.parcel}
        warn={scene.warn}
        toy
        onDrive={drive}
        className="-mx-4 mt-2 h-(--picture) [--picture:clamp(15rem,42svh,25rem)] sm:-mx-6 lg:mx-0"
      />
      <Route
        stops={card.stations}
        at={card.stations.findLastIndex((s) => s.reached)}
        line={line}
        label={t("Way of the parcel")}
      />

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="text-sm text-muted">
          {t("The van shows the saved status, not a live position.")}{" "}
          <span className="motion-reduce:hidden">{t("Pull it back and let go.")}</span>
        </p>
        <Button
          variant="quiet"
          className="-mr-3 motion-reduce:hidden max-sm:-ml-3"
          disabled={scene.stop === STOPS.warehouse}
          onClick={() => setAgain((n) => n + 1)}
        >
          <RotateCcw aria-hidden />
          {t("Watch the whole way")}
        </Button>
      </div>

      <div key={card.id} className="mt-6 animate-rise sm:mt-8">
        {card.panel}
      </div>
    </>
  );
}
