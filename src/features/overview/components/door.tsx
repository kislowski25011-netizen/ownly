"use client";

import { useEffect, useRef, useState } from "react";

const LIGHTS = ["day", "evening"] as const;
/** The light only changes once per visit. Someone who comes back from an order finds the page as it was. */
let arrived = false;

/** Our own picture of a front door, by day for the light look and in the evening for the dark one. Decoration only. */
export function Door() {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"wait" | "play" | "still">(() => (arrived ? "still" : "wait"));
  const [first, setFirst] = useState<string | null>(null);
  useEffect(() => {
    if (arrived || !box.current) return;
    let left = false;
    const images = [...box.current.querySelectorAll("img")];
    const top = images.reduce((a, b) => (getComputedStyle(b).zIndex > getComputedStyle(a).zIndex ? b : a));
    const other = images.find((i) => i !== top)!;
    const seen = (image: HTMLImageElement) => image.decode().then(() => true, () => false); // prettier-ignore
    void (async () => {
      await seen(top);
      // The second picture is only worth a short wait.
      const both = await Promise.race([seen(other), new Promise<boolean>((done) => setTimeout(done, 400, false))]);
      if (left) return;
      arrived = true;
      setFirst(both ? top.dataset.light! : null);
      setState("play");
    })();
    return () => {
      left = true;
    };
  }, []);
  return (
    <div aria-hidden className="absolute inset-0 overflow-clip bg-sunken">
      <div ref={box} data-state={state} className="door absolute inset-0">
        {LIGHTS.map((light) => (
          <picture key={light}>
            <source media="(width < 40rem)" srcSet={`/overview/${light}-tall.webp`} />

            <img src={`/overview/${light}.webp`} alt="" data-light={light} data-first={first === light || undefined} />
          </picture>
        ))}
      </div>
    </div>
  );
}
