"use client";

import { useT } from "@/i18n/client";
import { useState } from "react";
import { Status } from "@/components/ui/feedback";
import { Lifeline } from "@/components/ui/lifeline";
import { buildLifeline, orderHeadline } from "@/features/orders/lifeline";
import { cn } from "@/lib/utils";
import { demoOrder, MOMENTS, type Path } from "../demo-data";

/** One example purchase that visitors move through time. It runs the app's own deadline and timeline code. */
export function LifelineDemo() {
  const t = useT();
  const [path, setPath] = useState<Path>("keep");
  const [index, setIndex] = useState(3);
  const moments = MOMENTS[path];
  const { order, today } = demoOrder(path, index, t);
  const context = { today, locale: t.language === "de" ? "de-DE" : "en-GB", t };
  const headline = orderHeadline(order, context);

  return (
    <div className="rounded-xl border bg-surface p-5 shadow-float sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-lg font-semibold">{t("Rain jacket, €89.90")}</p>
          <p className="text-sm text-muted">{t("Example purchase with a 30-day return window")}</p>
        </div>
        <div role="group" aria-label={t("What you do with it")} className="flex gap-1 rounded-lg bg-sunken p-1">
          {(["keep", "return"] as const).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={path === p}
              onClick={() => {
                setPath(p);
                setIndex(p === "keep" ? 3 : 4);
              }}
              className={cn(
                "h-9 rounded-md px-3.5 text-sm transition-colors",
                path === p ? "bg-surface font-medium shadow-lift" : "text-muted hover:text-ink",
              )}
            >
              {p === "keep" ? t("Keep it") : t("Send it back")}
            </button>
          ))}
        </div>
      </div>

      <Lifeline
        label={t("Timeline of this purchase")}
        stages={buildLifeline(order, context)}
        className="my-7 min-h-[15.5rem] content-start sm:my-9 sm:min-h-0"
      />

      <div className="grid gap-5 border-t pt-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div aria-live="polite" className="min-h-[4.75rem] sm:min-h-[3.25rem]">
          <Status tone={headline.tone} className="font-medium">
            {headline.text}
          </Status>
          <p key={`${path}${index}`} className="mt-0.5 animate-fade">
            {t(moments[index].note)}
          </p>
        </div>
        <div role="group" aria-label={t("Move through time")} className="flex flex-wrap gap-1">
          {moments.map((m, i) => (
            <button
              key={m.day}
              type="button"
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
              className={cn(
                "h-10 rounded-md px-3 text-sm transition-colors",
                i === index ? "bg-ink font-medium text-canvas" : "text-muted hover:bg-sunken hover:text-ink",
              )}
            >
              {t(m.label)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
