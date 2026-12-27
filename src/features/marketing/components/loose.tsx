"use client";

import gsap from "gsap";
import { type ReactNode, useEffect, useRef } from "react";

const REACH = 190;

/**
 * Notes that lie around loosely: they give way to the pointer, can be picked up and thrown, and swing back.
 * Only while they are scattered. Where the page scrolls them to is up to the stylesheet, this adds to it.
 */
export function Loose({ className, children }: { className?: string; children: ReactNode }) {
  const list = useRef<HTMLDListElement>(null);

  useEffect(() => {
    const box = list.current!;
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference) and (min-height: 44rem)", () => {
      const notes = [...box.children].map((child) => ({
        node: child as HTMLElement,
        x: 0,
        y: 0,
        speedX: 0,
        speedY: 0,
        aimX: 0,
        aimY: 0,
      }));
      type Note = (typeof notes)[number];
      let held: { note: Note; x: number; y: number; fromX: number; fromY: number } | null = null;
      let moving = false;
      /** They lie scattered as long as the finished entry behind them is still see-through. */
      const scattered = () => {
        const sheet = box.parentElement!.querySelector("[data-sheet]");
        return !!sheet && +getComputedStyle(sheet).opacity < 0.4;
      };

      function frame(_: number, passed: number) {
        const step = Math.min(passed, 32) / 1000;
        let busy = false;
        for (const note of notes) {
          if (held?.note !== note) {
            // A spring that swings once or twice before it rests.
            note.speedX += ((note.aimX - note.x) * 95 - note.speedX * 9) * step;
            note.speedY += ((note.aimY - note.y) * 95 - note.speedY * 9) * step;
            note.x += note.speedX * step;
            note.y += note.speedY * step;
          }
          if (Math.abs(note.x) + Math.abs(note.y) + Math.abs(note.speedX) + Math.abs(note.speedY) > 0.3) busy = true;
          note.node.style.translate = `${note.x.toFixed(1)}px ${note.y.toFixed(1)}px`;
          note.node.style.rotate = `${gsap.utils.clamp(-14, 14, note.x * 0.03 + note.speedX * 0.006).toFixed(2)}deg`;
        }
        if (busy || held) return;
        moving = false;
        gsap.ticker.remove(frame);
      }
      function wake() {
        if (moving) return;
        moving = true;
        gsap.ticker.add(frame);
      }
      function calm() {
        for (const note of notes) note.aimX = note.aimY = 0;
        wake();
      }

      const quiet = new AbortController();
      const on = { signal: quiet.signal };
      box.addEventListener(
        "pointerdown",
        (event) => {
          const note = notes.find(({ node }) => node.contains(event.target as Node));
          if (!note || event.button || !scattered()) return;
          event.preventDefault();
          for (const other of notes) other.aimX = other.aimY = 0;
          held = { note, x: event.clientX, y: event.clientY, fromX: note.x, fromY: note.y };
          note.speedX = note.speedY = 0;
          note.node.style.zIndex = "2";
          note.node.setPointerCapture(event.pointerId);
          wake();
        },
        on,
      );
      let last = { x: 0, y: 0, time: 0 };
      box.addEventListener(
        "pointermove",
        (event) => {
          if (held) {
            const { note } = held;
            const passed = Math.max(event.timeStamp - last.time, 1) / 1000;
            note.x = held.fromX + event.clientX - held.x;
            note.y = held.fromY + event.clientY - held.y;
            note.speedX = note.speedX * 0.5 + gsap.utils.clamp(-2600, 2600, (event.clientX - last.x) / passed) * 0.5;
            note.speedY = note.speedY * 0.5 + gsap.utils.clamp(-2600, 2600, (event.clientY - last.y) / passed) * 0.5;
          }
          last = { x: event.clientX, y: event.clientY, time: event.timeStamp };
        },
        on,
      );
      for (const end of ["pointerup", "pointercancel"] as const)
        box.addEventListener(
          end,
          () => {
            if (held) held.note.node.style.zIndex = "";
            held = null;
          },
          on,
        );
      box.closest("[data-loose]")!.addEventListener(
        "pointermove",
        (raw) => {
          const event = raw as PointerEvent;
          if (event.pointerType !== "mouse" || held) return;
          const loose = scattered();
          box.dataset.free = String(loose);
          const places = notes.map(({ node }) => node.getBoundingClientRect());
          notes.forEach((note, i) => {
            const at = places[i]!;
            const x = at.left + at.width / 2 - note.x - event.clientX;
            const y = at.top + at.height / 2 - note.y - event.clientY;
            // The one under the pointer stays where it is, so that it can be picked up.
            const under = Math.abs(x) < at.width / 2 && Math.abs(y) < at.height / 2;
            const push = loose && !under ? Math.max(0, 1 - Math.hypot(x / 1.8, y) / REACH) ** 2 * 64 : 0;
            const far = Math.hypot(x, y) || 1;
            note.aimX = (x / far) * push;
            note.aimY = (y / far) * push;
          });
          wake();
        },
        on,
      );
      box.closest("[data-loose]")!.addEventListener("pointerleave", calm, on);

      return () => {
        quiet.abort();
        gsap.ticker.remove(frame);
        for (const { node } of notes) node.style.translate = node.style.rotate = "";
      };
    });
    return () => media.revert();
  }, []);

  return (
    <dl ref={list} className={className}>
      {children}
    </dl>
  );
}
