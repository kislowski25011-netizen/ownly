"use client";

import "lenis/dist/lenis.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ReactLenis, useLenis } from "lenis/react";
import { useEffect } from "react";

gsap.registerPlugin(ScrollTrigger);

/**
 * Lets the wheel glide and drives the scenes marked with `data-scene` further down the page.
 * Everything stands there finished without scripts and with reduced motion, touch keeps its own scrolling.
 */
export function Scroll() {
  useLenis(ScrollTrigger.update);

  useEffect(() => {
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      for (const scene of document.querySelectorAll<HTMLElement>("[data-scene]")) {
        const passing = { trigger: scene, start: "top bottom", end: "bottom top", scrub: true };
        const arriving = { trigger: scene, start: "top 92%", end: "top 12%", scrub: 0.4 };
        const picture = scene.querySelector("img");
        if (picture)
          gsap.fromTo(
            picture,
            { scale: 1.18, yPercent: -5 },
            { scale: 1.04, yPercent: 1.5, ease: "none", scrollTrigger: passing },
          );
        if (scene.dataset.scene === "photo") {
          gsap.fromTo(
            scene,
            { clipPath: "inset(12% 18% round 22px)" },
            { clipPath: "inset(0% 0% round 22px)", ease: "none", scrollTrigger: { ...arriving, end: "top 36%" } },
          );
          gsap.from(scene.querySelector("figcaption"), {
            autoAlpha: 0,
            y: 70,
            ease: "power2.out",
            scrollTrigger: { ...arriving, start: "top 44%" },
          });
        }
        if (scene.dataset.scene === "row")
          gsap.from(scene.querySelector("[data-rule]"), {
            scaleX: 0,
            ease: "none",
            scrollTrigger: { ...arriving, end: "top 45%" },
          });
      }
    });
    return () => media.revert();
  }, []);

  return <ReactLenis root options={{ autoRaf: true, anchors: true, stopInertiaOnNavigate: true, lerp: 0.11 }} />;
}
